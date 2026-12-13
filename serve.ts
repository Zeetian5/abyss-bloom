// Tiny static server for playing Abyss Bloom locally: node serve.ts
// then open http://localhost:8080 in a desktop browser.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const gameDir = join(new URL('.', import.meta.url).pathname, 'game');
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (request, response) => {
  const urlPath = decodeURIComponent((request.url || '/').split('?')[0]);
  const relative = normalize(urlPath === '/' ? 'index.html' : urlPath.slice(1));
  if (relative.startsWith('..')) {
    response.writeHead(403).end('forbidden');
    return;
  }
  try {
    const body = await readFile(join(gameDir, relative));
    response.writeHead(200, {
      'content-type': types[extname(relative)] || 'application/octet-stream',
    });
    response.end(body);
  } catch (error) {
    response.writeHead(404).end('not found');
  }
});

server.listen(8080, () => {
  console.log('Abyss Bloom at http://localhost:8080');
});
