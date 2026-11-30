// One social preview image per published lesson, at /og/<lesson path>.png.
import type { APIRoute, GetStaticPaths } from 'astro';
import { getOutline } from '../../lib/curriculum';
import { renderOgImage } from '../../lib/ogImage';

export const getStaticPaths: GetStaticPaths = async () => {
  const { flat } = await getOutline();
  return flat
    .filter((l) => l.entry)
    .map((l) => ({
      params: { slug: l.entry!.id },
      props: {
        kicker: `Part ${l.part.number}: ${l.part.title}${l.module.slug ? ` · ${l.module.title}` : ''}`,
        title: l.entry!.data.title,
        description: l.entry!.data.description,
        badge: l.id,
      },
    }));
};

export const GET: APIRoute = ({ props }) =>
  new Response(new Uint8Array(renderOgImage(props as Parameters<typeof renderOgImage>[0])), {
    headers: { 'Content-Type': 'image/png' },
  });
