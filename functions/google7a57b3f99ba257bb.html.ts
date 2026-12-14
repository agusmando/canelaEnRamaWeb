import type { Env } from './_lib/api';

/**
 * GET /google7a57b3f99ba257bb.html — archivo de verificación de Google Search Console.
 *
 * Pages redirige (308) los assets `*.html` a la URL sin extensión, lo que rompería
 * la verificación de Google que exige el URL exacto. Esta Function lo sirve con 200.
 * El archivo estático equivalente vive en `public/google7a57b3f99ba257bb.html`.
 */

const BODY = 'google-site-verification: google7a57b3f99ba257bb.html';

export const onRequestGet: PagesFunction<Env> = () =>
  new Response(BODY, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
