import { serializeJsonLd, SITE_NAME } from '../../src/app/lib/seo';
import { withSecurityHeaders } from './api';

/**
 * Inyecta title, description, canonical, robots, Open Graph, Twitter y JSON-LD
 * en el HTML estático que sirve Pages, para los crawlers y previews que no
 * ejecutan JS. La SPA (`useSeo`) escribe los mismos campos al arrancar.
 *
 * `page` debe ser la respuesta HTML original (index.html): se limpia la
 * metadata por defecto y se agrega la de la página.
 */
export interface SeoInjection {
  /** Title completo (ya con el sufijo " · Canela en Rama"). */
  title: string;
  description: string;
  /** URL canónica absoluta; también se usa como og:url. */
  url: string;
  /** Imagen absoluta para og/twitter. */
  image: string;
  type?: 'website' | 'product';
  /** Solo con `type: 'product'`. */
  price?: number | null;
  /** `content` del meta robots (p. ej. 'noindex, follow'). */
  robots?: string;
  /** Documentos schema.org; se publican como un único array JSON-LD. */
  jsonLd?: unknown[];
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function applySeo(page: Response, seo: SeoInjection, cacheControl = 'public, max-age=0, s-maxage=300, must-revalidate'): Response {
  const headers = withSecurityHeaders(new Headers(page.headers));
  // El cuerpo cambia: el ETag / largo del index.html original ya no sirven.
  headers.delete('ETag');
  headers.delete('Last-Modified');
  headers.delete('Content-Length');
  headers.set('Cache-Control', cacheControl);

  const meta: [attr: 'name' | 'property', key: string, value: string][] = [
    ['name', 'description', seo.description],
    ['property', 'og:site_name', SITE_NAME],
    ['property', 'og:locale', 'es_AR'],
    ['property', 'og:type', seo.type ?? 'website'],
    ['property', 'og:title', seo.title],
    ['property', 'og:description', seo.description],
    ['property', 'og:image', seo.image],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:url', seo.url],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', seo.title],
    ['name', 'twitter:description', seo.description],
    ['name', 'twitter:image', seo.image],
  ];
  if (seo.robots) meta.push(['name', 'robots', seo.robots]);
  if (seo.price != null) {
    meta.push(['property', 'product:price:amount', seo.price.toFixed(2)], ['property', 'product:price:currency', 'ARS']);
  }

  const head = [
    `<link rel="canonical" href="${escapeAttr(seo.url)}" />`,
    ...meta.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escapeAttr(value)}" />`),
    ...(seo.jsonLd?.length ? [`<script type="application/ld+json" id="seo-jsonld">${serializeJsonLd(seo.jsonLd)}</script>`] : []),
  ].join('\n    ');

  const remove = {
    element: (el: Element) => {
      el.remove();
    },
  };
  return new HTMLRewriter()
    .on('title', {
      element: (el) => {
        el.setInnerContent(seo.title);
      },
    })
    // Se borran los valores por defecto de index.html y se agregan los de la página.
    .on('meta[name="description"]', remove)
    .on('meta[name="robots"]', remove)
    .on('meta[property^="og:"]', remove)
    .on('meta[property^="product:"]', remove)
    .on('meta[name^="twitter:"]', remove)
    .on('link[rel="canonical"]', remove)
    .on('head', {
      element: (el) => {
        el.append(`\n    ${head}\n  `, { html: true });
      },
    })
    .transform(new Response(page.body, { status: page.status, headers }));
}
