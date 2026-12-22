import type { Image } from "sanity";
import { heroSlugsPorDefecto } from "../hero";
import { getArtworksBySlugs, isSanityConfigured } from "./artworks";
import { client } from "./client";
import { urlFor } from "./image";
import { heroQuery } from "./queries";
import type { HeroSlide } from "@/types";

type SanityHeroSlide = {
  id: string;
  titulo?: string;
  imagen?: Image;
};

/**
 * El punto de interés marcado en el Studio, como `object-position`. Sanity lo
 * da respecto al archivo original y la URL llega ya recortada, así que se
 * traslada al recorte.
 */
function posicion({ hotspot, crop }: Image): string | undefined {
  if (!hotspot) return undefined;
  const { left = 0, right = 0, top = 0, bottom = 0 } = crop ?? {};
  const porcentaje = (punto: number, inicio: number, fin: number) => {
    const valor = (punto - inicio) / (1 - inicio - fin);
    return `${Math.round(Math.min(1, Math.max(0, valor)) * 100)}%`;
  };
  return `${porcentaje(hotspot.x, left, right)} ${porcentaje(hotspot.y, top, bottom)}`;
}

/** Las fotos elegidas en "Hero de inicio"; si no hay, la selección original. */
export async function getHeroSlides(): Promise<HeroSlide[]> {
  if (isSanityConfigured) {
    const docs = await client.fetch<SanityHeroSlide[] | null>(heroQuery);
    const slides = (docs ?? []).flatMap(({ id, titulo, imagen }) => {
      // Una obra sin imagen, o una foto a medio subir, no puede ocupar el hero.
      if (!imagen?.asset) return [];
      const url = urlFor(imagen).url();
      return [
        {
          id,
          titulo: titulo ?? "",
          imagen: url,
          imagenBase: url,
          posicion: posicion(imagen),
        },
      ];
    });
    if (slides.length) return slides;
  }
  return getArtworksBySlugs(heroSlugsPorDefecto);
}
