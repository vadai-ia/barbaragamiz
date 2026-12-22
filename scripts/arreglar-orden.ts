/**
 * Corrige el campo `orderRank` de obras y series.
 *
 * La carga inicial lo guardó como "a000082", un formato que el Studio no
 * entiende: las obras nuevas salían al principio y arrastrar no funcionaba.
 * Reescribe esos valores en el formato correcto sin cambiar el orden actual.
 *
 * Uso:
 *   npx tsx scripts/arreglar-orden.ts            # vista previa, no escribe nada
 *   npx tsx scripts/arreglar-orden.ts --write    # escribe en Sanity
 *
 * Solo toca `orderRank`. No publica borradores ni modifica nada si el orden ya
 * es correcto, así que volver a ejecutarlo no deshace lo que se ordene después.
 *
 * Requiere en .env.local:
 *   NEXT_PUBLIC_SANITY_PROJECT_ID, NEXT_PUBLIC_SANITY_DATASET, SANITY_API_WRITE_TOKEN
 */
import { readFileSync } from "node:fs";
import { createClient } from "@sanity/client";
import { esRangoValido, siguienteRango } from "./orden";

try {
  const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  for (const line of env.split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].trim();
    }
  }
} catch {
  // sin .env.local: se usan las variables ya presentes en el entorno
}

interface Doc {
  _id: string;
  _rev: string;
  titulo?: string;
  orderRank?: string;
}

/** El identificador sin el prefijo de borrador o de versión. */
const idBase = (id: string) =>
  id.replace(/^drafts\./, "").replace(/^versions\.[^.]+\./, "");

async function run() {
  const write = process.argv.includes("--write");
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN;

  if (!projectId) {
    throw new Error("Falta NEXT_PUBLIC_SANITY_PROJECT_ID en .env.local");
  }
  if (write && !token) {
    throw new Error("Falta SANITY_API_WRITE_TOKEN en .env.local");
  }
  if (!token) {
    console.log("Sin token: la vista previa no incluye los borradores.\n");
  }

  const client = createClient({
    projectId,
    dataset,
    apiVersion: "2024-07-06",
    token,
    useCdn: false,
    // Con los borradores, que también guardan su propio orden.
    perspective: "raw",
  });

  const transaction = client.transaction();
  let cambios = 0;

  for (const tipo of ["artwork", "serie"]) {
    const docs = await client.fetch<Doc[]>(
      `*[_type == $tipo]{ _id, _rev, titulo, orderRank }`,
      { tipo }
    );

    // Un documento y su borrador ocupan el mismo puesto: manda el publicado.
    const grupos = new Map<string, Doc[]>();
    for (const doc of docs) {
      const id = idBase(doc._id);
      grupos.set(id, [...(grupos.get(id) ?? []), doc]);
    }
    const puestos = [...grupos.entries()].map(([id, copias]) => ({
      id,
      copias,
      principal: copias.find((doc) => doc._id === id) ?? copias[0],
    }));

    const rangos = puestos.map(({ principal }) => principal.orderRank);
    const correcto =
      docs.every((doc) => esRangoValido(doc.orderRank)) &&
      new Set(rangos).size === rangos.length;
    if (correcto) {
      console.log(`${tipo}: ${puestos.length} documentos, orden correcto.\n`);
      continue;
    }

    // Comparación por código, como ordena Sanity. Sin valor, al final.
    const clave = (rango?: string) => rango ?? "\uffff";
    puestos.sort((a, b) => {
      const x = clave(a.principal.orderRank);
      const y = clave(b.principal.orderRank);
      if (x !== y) return x < y ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    });

    console.log(`${tipo}: ${puestos.length} documentos`);
    let rango: string | undefined;
    puestos.forEach(({ copias, principal }, index) => {
      rango = siguienteRango(rango);
      const nuevo = rango;
      console.log(
        `  ${String(index + 1).padStart(3)}. ${principal.titulo ?? "(sin título)"}: ${principal.orderRank ?? "sin orden"} → ${nuevo}`
      );
      for (const doc of copias) {
        if (doc.orderRank === nuevo) continue;
        // Con la revisión: si alguien edita a la vez, no se escribe nada.
        transaction.patch(doc._id, {
          ifRevisionID: doc._rev,
          set: { orderRank: nuevo },
        });
        cambios += 1;
      }
    });
    console.log("");
  }

  if (!cambios) {
    console.log("No hay nada que corregir.");
    return;
  }
  if (!write) {
    console.log(
      `${cambios} cambios pendientes. Vista previa: no se ha escrito nada.\nEjecuta 'npx tsx scripts/arreglar-orden.ts --write' para aplicarlos.`
    );
    return;
  }

  // Una sola transacción: o se corrige todo o no cambia nada.
  await transaction.commit({ visibility: "async" });
  console.log(`${cambios} documentos corregidos ✅`);
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
