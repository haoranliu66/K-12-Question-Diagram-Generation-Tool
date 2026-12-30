import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { build } from './build.mjs';
const page = readFileSync(build());
const port = Number(process.env.PORT || 4173);
const server = createServer((req, res) => {
  if (!['/', '/index.html'].includes(req.url)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(page);
});
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + '/'));
