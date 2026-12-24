/**
 * Server Preview Lokal Tanpa Dependensi Eksternal
 * Merender template GAS `src/frontend/index.html` dengan menyelesaikan `<?!= include('...') ?>`
 * agar keseluruhan UI dapat diuji pada browser desktop, tablet, dan smartphone secara lokal.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const SRC_DIR = path.resolve(__dirname, '..', 'src');
const PORT = Number(process.env.PORT || 4173);

function resolveIncludes(htmlContent) {
  return htmlContent.replace(/<\?!=\s*include\(['"]([^'"]+)['"]\)\s*\?>/g, (_, relPath) => {
    const filePath = path.join(SRC_DIR, `${relPath}.html`);
    if (!fs.existsSync(filePath)) {
      return `<!-- Missing include: ${relPath}.html -->`;
    }
    const inner = fs.readFileSync(filePath, 'utf8');
    return resolveIncludes(inner);
  });
}

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/?')) {
    const indexPath = path.join(SRC_DIR, 'frontend', 'index.html');
    const raw = fs.readFileSync(indexPath, 'utf8');
    const rendered = resolveIncludes(raw);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(rendered);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server berjalan di http://127.0.0.1:${PORT}`);
});
