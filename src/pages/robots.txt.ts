import type { APIRoute } from 'astro';

const fallback = 'https://zine.rileyperalta.com';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL(fallback);
  const sitemap = new URL('sitemap-index.xml', origin).href;

  return new Response(
    `# Cloudflare prepends the managed training-crawler block; this file carries only extras.
User-agent: FacebookBot
Disallow: /

User-agent: YouBot
Disallow: /

User-agent: SemrushBot-BA
Disallow: /

User-agent: AI2Bot
Disallow: /

User-agent: Timpibot
Disallow: /

User-agent: img2dataset
Disallow: /

User-agent: PerplexityBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: Perplexity-User
Allow: /

Sitemap: ${sitemap}
`,
    {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    },
  );
};
