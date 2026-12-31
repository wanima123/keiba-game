// 開発用サーバー: node tools/serve.js → http://localhost:8080
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), type = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
exports.start = port => new Promise(ok => {
  const s = http.createServer((q, r) => {
    const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
    if (!f.startsWith(root + path.sep)) { r.statusCode = 403; return r.end(); }
    fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', type[path.extname(f)] || 'application/octet-stream'); r.setHeader('cache-control', 'no-store'); r.end(b); });
  }).listen(port, '127.0.0.1', () => ok(s));
});
if (require.main === module) exports.start(8080).then(() => console.log('http://localhost:8080'));
