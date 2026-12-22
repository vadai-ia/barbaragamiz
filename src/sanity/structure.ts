import { orderableDocumentListDeskItem } from "@sanity/orderable-document-list";
import type { ListItem, StructureResolver } from "sanity/structure";
import type { ArtworkCategory } from "../types";
import { HERO_ID } from "./hero";

/**
 * Una entrada de menú por disciplina. Cada lista llega ya filtrada y su botón
 * de crear trae la categoría puesta (ver `templates` en sanity.config.ts), así
 * que una fotografía no puede acabar guardada como pintura por no haber visto
 * el selector. El orden de cada lista se arrastra y es el que usa la web.
 */
const disciplinas: {
  categoria: ArtworkCategory;
  titulo: string;
  nueva: string;
  template: string;
  id: string;
}[] = [
  {
    categoria: "Pintura",
    titulo: "Pinturas",
    nueva: "Nueva pintura",
    template: "artwork-pintura",
    id: "obras-pintura",
  },
  {
    categoria: "Escultura",
    titulo: "Esculturas",
    nueva: "Nueva escultura",
    template: "artwork-escultura",
    id: "obras-escultura",
  },
  {
    categoria: "Fotografía",
    titulo: "Fotografías",
    nueva: "Nueva fotografía",
    template: "artwork-fotografia",
    id: "obras-fotografia",
  },
];

/**
 * Decide qué lista atiende cada "crear" o "editar" del panel.
 *
 * El plugin de listas ordenables no mira el tipo de documento: por defecto una
 * lista acepta cualquier petición y con `createIntent: false` las rechaza
 * todas. Así, Series se quedaba con las de las obras y "Nueva pintura" abría
 * el formulario de una serie.
 */
function atiende(
  item: ListItem,
  acepta: (accion: string, params: Record<string, string | undefined>) => boolean
): ListItem {
  Object.assign(item.child as object, { canHandleIntent: acepta });
  return item;
}

export const structure: StructureResolver = (S, context) =>
  S.list()
    .title("Contenido")
    .items([
      S.listItem()
        .id(HERO_ID)
        .title("Hero de inicio")
        .child(
          S.document()
            .id(HERO_ID)
            .schemaType(HERO_ID)
            .documentId(HERO_ID)
            .title("Hero de inicio")
        ),
      S.divider(),
      ...disciplinas.map(({ categoria, titulo, nueva, template, id }) =>
        atiende(
          orderableDocumentListDeskItem({
            type: "artwork",
            id,
            title: titulo,
            filter: "categoria == $categoria",
            params: { categoria },
            // Sustituye al "Create new" genérico, que no fijaba la categoría.
            createIntent: false,
            menuItems: [
              S.menuItem()
                .title(nueva)
                .intent({
                  type: "create",
                  // La tupla es [destino, valores del modelo]: el modelo ya
                  // lleva la categoría, así que no hace falta pasarle nada.
                  params: [{ type: "artwork", template }, {}],
                })
                .serialize(),
            ],
            S,
            context,
          }),
          // Editar no: solo se conoce el tipo, no la disciplina. Sin lista que
          // lo reclame, el panel abre la obra directamente.
          (accion, params) =>
            accion === "create" && params.template === template
        )
      ),
      S.divider(),
      atiende(
        orderableDocumentListDeskItem({
          type: "serie",
          title: "Series",
          S,
          context,
        }),
        (_accion, params) => params.type === "serie"
      ),
      S.divider(),
      S.documentTypeListItem("post").title("Exposiciones"),
    ]);
