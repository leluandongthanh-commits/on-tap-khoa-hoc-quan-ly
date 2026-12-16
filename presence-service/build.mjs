import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');
const dist = new URL('dist/', root);
const files = [
  ['/', 'index.html', 'text/html; charset=utf-8'],
  ['/dashboard.css', 'dashboard.css', 'text/css; charset=utf-8'],
  ['/dashboard.js', 'dashboard.js', 'text/javascript; charset=utf-8'],
];
const assets = await Promise.all(files.map(async ([path, file, type]) => [
  path, { type, body: await read(`public/${file}`) },
]));

await mkdir(new URL('server/', dist), { recursive: true });
await mkdir(new URL('.openai/', dist), { recursive: true });
await cp(new URL('.openai/hosting.json', root), new URL('.openai/hosting.json', dist));
await cp(new URL('drizzle/', root), new URL('drizzle/', dist), { recursive: true });
await cp(new URL('worker.js', root), new URL('server/presence.mjs', dist));
await writeFile(new URL('server/index.js', dist), `
import presence from './presence.mjs';

const assets = new Map(${JSON.stringify(assets)});
const assetHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    if (request.method === 'GET' || request.method === 'HEAD') {
      const asset = assets.get(path);
      if (asset) {
        return new Response(request.method === 'HEAD' ? null : asset.body, {
          headers: { ...assetHeaders, 'Content-Type': asset.type },
        });
      }
    }
    return presence.fetch(request, env, context);
  },
};
`);
