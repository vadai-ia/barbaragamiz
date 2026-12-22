import { defineArrayMember, defineField, defineType } from "sanity";
import { HERO_ID, HERO_MAX, heroSlugsPorDefecto } from "../hero";

/**
 * Las fotos de fondo del hero de la portada. Es un documento único (ver
 * `structure.ts`): no se crea ni se borra, solo se edita.
 */
export const heroInicio = defineType({
  name: HERO_ID,
  title: "Hero de inicio",
  type: "document",
  fields: [
    defineField({
      name: "imagenes",
      title: "Fotos del hero",
      description:
        "Las fotos que se ven de fondo al abrir la página de inicio. Añade obras del catálogo o sube fotos sueltas, y arrástralas para cambiar el orden. Funcionan mejor las horizontales, de 2400 px de ancho o más. Si la lista queda vacía, se usa la selección original.",
      type: "array",
      of: [
        defineArrayMember({
          type: "reference",
          title: "Obra del catálogo",
          to: [{ type: "artwork" }],
          // Aquí se elige entre lo que ya existe; las obras se crean en su lista.
          options: { disableNew: true },
        }),
        defineArrayMember({
          name: "foto",
          type: "image",
          title: "Subir una foto",
          options: { hotspot: true },
          fields: [
            defineField({
              name: "alt",
              title: "Descripción de la foto",
              description:
                "La leen los buscadores y los lectores de pantalla. No se ve en la web.",
              type: "string",
            }),
          ],
          preview: {
            select: { title: "alt", media: "asset" },
            prepare: ({ title, media }) => ({
              title: title || "Foto sin descripción",
              subtitle: "Foto subida",
              media,
            }),
          },
        }),
      ],
      // La primera vez el panel se abre con las fotos que ya están en la web,
      // para que añadir una no haga desaparecer las demás.
      initialValue: async (_params, { getClient }) => {
        const obras = await getClient({ apiVersion: "2024-07-06" }).fetch<
          { _id: string; slug: string }[]
        >(
          `*[_type == "artwork" && slug.current in $slugs && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{ _id, "slug": slug.current }`,
          { slugs: heroSlugsPorDefecto }
        );
        return heroSlugsPorDefecto.flatMap((slug) => {
          const obra = obras.find((item) => item.slug === slug);
          return obra
            ? [{ _type: "reference", _key: slug, _ref: obra._id }]
            : [];
        });
      },
      validation: (rule) =>
        rule
          .unique()
          .max(HERO_MAX)
          .error(`Máximo ${HERO_MAX} fotos y sin repetir.`),
    }),
  ],
  preview: {
    prepare: () => ({ title: "Hero de inicio" }),
  },
});
