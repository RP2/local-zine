import type { APIRoute } from 'astro';

const fallback = 'https://zine.rileyperalta.com';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL(fallback);
  const sitemap = new URL('sitemap-index.xml', origin).href;

  return new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`,
    {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    },
  );
};
