// Tiny static server for local use: node tools/serve.js, then open http://localhost:8650
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
http.createServer((q, r) => {
  const f = { '/': 'index.html', '/engine.js': 'engine.js', '/puzzles.js': 'puzzles.js', '/app.js': 'app.js', '/guide.js': 'guide.js', '/examples.js': 'examples.js', '/manifest.json': 'manifest.json', '/icon-192.png': 'icon-192.png', '/icon-512.png': 'icon-512.png' }[q.url.split('?')[0]];
  if (!f) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': type[path.extname(f)], 'cache-control': 'no-store' }); fs.createReadStream(path.join(root, f)).pipe(r);
}).listen(8650, '127.0.0.1');
