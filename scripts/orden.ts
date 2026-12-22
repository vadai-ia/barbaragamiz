import { LexoRank } from "lexorank";

/** `true` si el Studio entiende el valor (formato LexoRank, `0|hzzzzz:`). */
export function esRangoValido(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  try {
    LexoRank.parse(valor);
    return true;
  } catch {
    return false;
  }
}

/**
 * El `orderRank` que va detrás de otro, o el primero si no se pasa ninguno.
 * Deja el mismo hueco que el Studio para poder arrastrar documentos en medio.
 */
export function siguienteRango(anterior?: string | null): string {
  if (anterior && !esRangoValido(anterior)) {
    throw new Error(
      `El orden guardado ("${anterior}") no es válido. Ejecuta antes 'npx tsx scripts/arreglar-orden.ts --write'.`
    );
  }
  const base = anterior ? LexoRank.parse(anterior) : LexoRank.min();
  return base.genNext().genNext().toString();
}
