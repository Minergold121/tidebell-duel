// serve.ts — play Tidebell Duel locally: `node serve.ts`, then open the URL.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), 'game');
const types: Record<string, string> = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
};
createServer((req, res) => {
  const path = normalize(join(root, (req.url ?? '/').split('?')[0] === '/'
    ? 'index.html' : (req.url ?? '/').split('?')[0]));
  if (!path.startsWith(root) || !existsSync(path)) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
  res.end(readFileSync(path));
}).listen(8080, () => console.log('TIDEBELL DUEL at http://localhost:8080'));
