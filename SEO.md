# SEO — Canela en Rama

Optimización técnica y de contenido para React + Vite + Cloudflare Pages (plan gratuito).
Sitio: https://canelaenrama.com.ar · Alias de Pages: https://canelaenrama.pages.dev.

> La configuración correcta **no garantiza indexación**. Verificar siempre desde
> Google Search Console (pasos al final).

## Arquitectura implementada

La tienda es una SPA: el HTML inicial es casi vacío y React pinta el contenido.
Para que Google y los crawlers sin JS (WhatsApp, Facebook, Instagram) vean
metadata y contenido correcto se usa una combinación de:

1. **Metadata client-side** — `src/app/hooks/useSeo.ts` (vía `useDocumentTitle`)
   escribe title, description, canonical, robots, Open Graph, Twitter Cards y
   JSON-LD en cada página. Los datos compartidos viven en `src/app/lib/seo.ts`.
2. **Pages Functions** (`functions/`) — reescriben el `index.html` servido y
   agregan la metadata de la ruta antes de enviarlo, usando la API del backend:
   - `functions/producto/[id].ts` → metadata + JSON-LD `Product` + `BreadcrumbList`
     por producto; 404 real si el id no existe o está inactivo.
   - `functions/productos.ts` → metadata del catálogo y de cada categoría
     (`/productos?categoria=<slug>`), con `CollectionPage`, `ItemList` y
     `BreadcrumbList`; `noindex, follow` en combinaciones de filtros.
   - `functions/sitemap.xml.ts` → sitemap dinámico (páginas fijas + categorías +
     productos activos).
   - `functions/[[path]].ts` + `functions/_routes.json` → status **404 real**
     para rutas inexistentes (la SPA renderiza "Página no encontrada").
   - `functions/_lib/injectSeo.ts` → helper compartido que inyecta la metadata
     en el HTML (usado por las Functions anteriores).
3. **Archivos estáticos** — `public/robots.txt`, `public/_headers` (CSP y
   caché), `public/manifest.webmanifest`, favicons, `og-image.jpg` (1200×630)
   y `google<token>.html` (verificación de Search Console).

### Reglas de indexación

| URL | Indexable | Canonical |
| --- | --- | --- |
| `/`, `/ofertas`, `/contacto`, `/envios` | sí | sí misma |
| `/productos` | sí | `/productos` |
| `/productos?categoria=<slug>` (una sola categoría, sin otros filtros) | sí | `/productos?categoria=<slug>` |
| `/productos` con `q`, varias categorías, etiquetas, marcas, ofertas, local o rango de precios | no (`noindex, follow`) | `/productos` |
| `/producto/:id` | sí | sí misma |
| `/carrito`, `/login`, `/registro`, `/recuperar`, `/auth/*`, `/mi-cuenta/*`, `/favoritos` | no | — |
| `/seguimiento` | sí | sí misma |
| `/seguimiento/:code` | no | — |
| Rutas inexistentes | — | HTTP 404 |

`orden` (ordenamiento) no genera URLs nuevas: se canoniza a la URL limpia.

### Datos estructurados (JSON-LD)

- `Store` (LocalBusiness) en la home: nombre, dirección (Colombia 1268,
  Godoy Cruz, Mendoza), teléfono, horarios vía `sameAs`/mapas y redes.
- `Product` + `Offer` en cada producto (precio, moneda ARS, stock).
- `BreadcrumbList` en home→productos→categoría→producto.
- `CollectionPage` + `ItemList` en las categorías.

No incluir en el schema datos que no estén visibles en la página (dirección,
teléfono, horarios y redes salen de `src/app/lib/contact.ts` y del backend).

## Cómo se genera el sitemap

No hay archivo estático: `functions/sitemap.xml.ts` lo genera en cada request
a partir de la API (`SITE_URL`/`API_URL` en las variables de entorno de Pages).
Se publica en `/sitemap.xml` con caché de 1 h en el edge.

## Cómo actualizar el SEO de productos y categorías

- **Producto**: título = nombre del producto; descripción = `product.description`
  o un texto generado; imagen = primera foto (transformada a 1200×630); todo
  sale solo de `productSeo()` en `src/app/lib/seo.ts`. No hace falta tocar nada
  al cargar productos nuevos: entran al sitemap y a las Functions automáticamente.
- **Categoría**: título = nombre; descripción = `Category.description` del
  backend (o texto por defecto). El slug de la URL es `slugify(nombre)`
  (`src/app/lib/shop.ts`). Categorías nuevas aparecen en sitemap y footer solas.
- **Página nueva**: agregar la ruta en `src/app/routes.tsx`, llamarla en
  `KNOWN_PATHS` de `functions/[[path]].ts`, darle `useDocumentTitle`/`useSeo`
  con título y descripción propios, y sumarla a `STATIC_PATHS` en
  `functions/sitemap.xml.ts` si es pública e indexable.

## Variables de entorno (Cloudflare Pages)

- `API_URL`: origen del backend sin `/api` (p. ej. `https://api.canelaenrama.com.ar`).
- `SITE_URL`: dominio canónico (`https://canelaenrama.com.ar`). Si falta, las
  Functions usan el origen del request (los `*.pages.dev` quedarían canónicos).

## Pasos pendientes en Google Search Console

1. Verificar la propiedad del dominio (`google<token>.html` ya está en `public/`
   para el método de archivo HTML; alternativamente DNS o meta tag).
2. Enviar `https://canelaenrama.com.ar/sitemap.xml`.
3. Pedir indexación de la home y de algunas categorías/productos representativos.
4. Revisar periódicamente: Indexación → Páginas, Core Web Vitals y
   Enhancements (Products, Breadcrumbs).
5. Si el sitio convive con `canelaenrama.pages.dev`, configurar la canonical ya
   lo resuelve (`SITE_URL`), pero conviene redirigir el alias si es posible.

## Mantenimiento del posicionamiento

- No crear landings de filtros indexables sin contenido diferencial.
- Mantener `Category.description` y `Product.description` cargados en el admin:
  son la fuente de las meta descriptions.
- Revisar Search Console cada pocas semanas: errores de rastreo, páginas
  excluidas y consultas con impresiones.
- No bloquear `/productos` en robots.txt: los filtros se manejan con `noindex`.

## Limitaciones conocidas

- El contenido de producto/categoría llega por JS: Google lo renderiza en una
  segunda pasada; la metadata ya va en el HTML servido, pero el texto completo
  del catálogo depende del renderizado de Google.
- El precio/stock del JSON-LD `Product` puede quedar desactualizado entre
  crawls (caché de 5 min en el edge).
- `priceRange`, horarios detallados y agregados de reseñas no se exponen en el
  schema por falta de datos confiables en frontend.
