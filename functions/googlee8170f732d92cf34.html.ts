import type { Env } from './_lib/api';

/**
 * GET /googlee8170f732d92cf34.html — archivo de verificación de Google Search Console.
 *
 * Pages redirige (308) los assets `*.html` a la URL sin extensión, lo que rompería
 * la verificación de Google que exige el URL exacto. Esta Function lo sirve con 200.
 * El archivo estático equivalente vive en `public/googlee8170f732d92cf34.html`.
 */

const BODY = 'google-site-verification: googlee8170f732d92cf34.html';

export const onRequestGet: PagesFunction<Env> = () =>
  new Response(BODY, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
