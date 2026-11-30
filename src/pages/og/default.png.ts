// The site-wide social preview image, used by pages that are not lessons.
import type { APIRoute } from 'astro';
import { renderOgImage } from '../../lib/ogImage';

export const GET: APIRoute = () =>
  new Response(
    new Uint8Array(
      renderOgImage({
        kicker: 'A free course',
        title: 'Machine learning, explained visually',
        description: 'From basic math to deep learning and large language models, with interactive pictures you can play with.',
      }),
    ),
    { headers: { 'Content-Type': 'image/png' } },
  );
