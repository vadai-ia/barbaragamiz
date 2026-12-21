# Despliegue

El sitio se publica como **ficheros estáticos** en Hostinger. No hay Node
corriendo en el servidor: LiteSpeed sirve HTML ya generado, por detrás de
Cloudflare.

## Publicar una versión nueva

```bash
npm install
npm run build        # genera la carpeta out/
```

Sube **todo el contenido de `out/`** a la raíz pública del dominio
(`public_html/`), reemplazando lo anterior.

Antes de subir, comprueba el resultado en local:

```bash
npx serve out        # y abre la URL que imprima
```

### Si subes por el Administrador de ficheros (zip)

Usa `npm run zip`, que deja el paquete listo en `../barbaragamiz-hostinger.zip`.
O en un paso: `npm run deploy` (build + zip).

Da igual quién lo genere, pero **el zip tiene que llevar las rutas con `/`**.
El estándar ZIP lo exige, y en Windows es fácil incumplirlo: `Compress-Archive`
y la API `ZipFile` de PowerShell escriben `\`. El extractor de Hostinger crea
entonces ficheros llamados `404\index.html` en lugar de carpetas; el sitio
aparece sin estilos, porque `_next/static/` no llega a existir. Ya pasó una vez.

`scripts/empaquetar-hostinger.ps1` escribe las entradas una a una con `/` y
aborta si alguna sale mal. Comprimir desde el Explorador (clic derecho →
Enviar a → Carpeta comprimida) también produce rutas válidas.

Al extraer en `public_html`, **borra antes lo que haya**: si quedaron ficheros
de una subida anterior fallida, se mezclan con los nuevos.

## `.htaccess`

Vive en [`public/.htaccess`](public/.htaccess), así que el build lo copia solo
a `out/.htaccess` y sube con el resto. **No lo borres al reemplazar ficheros.**
Hace tres cosas:

1. Redirige `/blog` y `/blog/<slug>` a `/exposiciones/...`. La sección cambió
   de nombre y las direcciones antiguas quedaron publicadas.
2. Sirve `/studio/index.html` para cualquier ruta bajo `/studio`. El panel de
   Sanity es una SPA y maneja sus propias direcciones internas
   (`/studio/structure`, `/studio/vision`...), que no existen como ficheros.
   Sin esta regla, recargar estando dentro del panel da un 404.
3. Fija el cacheo: HTML siempre revalidado, ficheros de `/_next/static`
   inmutables (llevan huella en el nombre).

## Configuración que depende del hosting

En [`next.config.ts`](next.config.ts):

- `output: "export"` — genera `out/` en vez de un servidor.
- `trailingSlash: true` — produce `obras/index.html`, que es la forma que ya
  servía el dominio. Cambiarlo rompería las direcciones existentes.
- `images.unoptimized: true` — sin servidor no hay optimizador. Las imágenes
  se sirven desde los CDN de Sanity y Cloudinary, que ya las entregan al
  tamaño pedido (ver el loader en `ArtworkSlider`).

Las páginas de obra, serie y exposición llevan `dynamicParams = false`: solo
existen las generadas en el build.

## Limitación importante: el contenido queda congelado

Las páginas se construyen con los datos que hay en Sanity **en el momento del
build**. El `revalidate = 60` de las páginas no tiene efecto sin servidor.

Consecuencia práctica: cuando Bárbara publica una obra nueva desde
`/studio`, se guarda bien en Sanity, pero **la web pública no la muestra**
hasta que se vuelva a hacer el build y se suba `out/`. Eso lo hace solo el
workflow de abajo; si no está configurado, hay que hacerlo a mano.

Esto afecta a todo el contenido: obras, series y exposiciones.

### Publicación automática (GitHub Actions + webhook de Sanity)

[`.github/workflows/publicar-hostinger.yml`](.github/workflows/publicar-hostinger.yml)
hace el build y sube `out/` a Hostinger por FTP. Se dispara:

- con cada push a `main`;
- cuando Sanity avisa de que se publicó algo (webhook → `repository_dispatch`
  de tipo `sanity-publish`);
- a mano, desde GitHub → Actions → *Publicar en Hostinger* → *Run workflow*.

Así, lo que Bárbara publica en `/studio` aparece en la web en 2–3 minutos.

La subida usa `lftp mirror --delete`: deja `public_html` igual que `out/`, y
**borra lo que no venga en el build** (salvo `.well-known/` y `cgi-bin/`). No
guardes ahí ficheros sueltos a mano: la siguiente publicación los quita.

**Secrets del repositorio** (GitHub → Settings → Secrets and variables →
Actions), con los datos de hPanel → Archivos → Cuentas FTP:

| Secret | Ejemplo |
| --- | --- |
| `FTP_SERVER` | la IP que muestre hPanel, sin `ftp://` delante |
| `FTP_USERNAME` | `u123456789.barbaragamiz` |
| `FTP_PASSWORD` | la de esa cuenta FTP |
| `FTP_SERVER_DIR` | `./` — la cuenta FTP ya entra en `public_html`. Con `public_html/` el sitio acaba en `public_html/public_html/` y la web no cambia (ya pasó) |

**Webhook en Sanity** (sanity.io/manage → proyecto `7f7uya6x` → API →
Webhooks → Create webhook):

- URL: `https://api.github.com/repos/vadai-ia/barbaragamiz/dispatches`
- Dataset: `production` · Trigger on: Create, Update, Delete
- Filter: `!(_id in path("drafts.**"))` (solo lo publicado, no los borradores)
- Projection: `{"event_type": "sanity-publish"}`
- HTTP method: `POST`
- HTTP headers: `Authorization: Bearer <token>` y
  `Accept: application/vnd.github+json`

El token es un *fine-grained personal access token* de GitHub limitado a este
repositorio con permiso **Contents: Read and write** (es el que exige el
endpoint `dispatches`). Caduca: cuando lo haga, la web deja de actualizarse
sola y hay que poner uno nuevo en el webhook.

Si una subida falla, se ve en la pestaña Actions de GitHub (y GitHub manda un
correo al dueño del repo).

### Alternativa: hosting con servidor

Hace falta un hosting donde Next pueda ejecutarse (Vercel y Netlify lo hacen
en su plan gratuito, conectados a este repositorio). Entonces:

- Cada push se publica solo.
- El `revalidate = 60` funciona: el contenido que Bárbara publique aparece
  en la web en un minuto, sin intervención de nadie.

Los cambios para volver a ese modo son revertir las tres opciones de
`next.config.ts` de arriba y devolver `dynamicParams` a `true`. El `.htaccess`
dejaría de usarse; las redirecciones volverían a `redirects()` en la config.

## Sanity

El panel **no se despliega aparte**: es la ruta `/studio` de este mismo
proyecto. Cuando subes `out/`, el panel nuevo va incluido.

El esquema de contenido (tipos de documento y menú del panel) vive en
`src/sanity/`. Cambiarlo requiere reconstruir y volver a subir.

Proyecto de Sanity: `7f7uya6x`, dataset `production`. Las variables van en
`.env.local` (no está en el repo): ver `NEXT_PUBLIC_SANITY_*`. El dominio debe
estar dado de alta en Sanity → API → CORS Origins con *Allow credentials*, o
el panel no autentica.
