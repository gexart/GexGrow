import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIST_DIR = path.resolve('apps/app/dist');
const OUTPUT_DIR = path.resolve('docs/screenshots/step-8');

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const [urlPath, queryStr] = req.url.split('?');
  let filePath = path.join(DIST_DIR, urlPath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  try {
    let content = fs.readFileSync(filePath);
    if (ext === '.html' && queryStr && queryStr.includes('theme=dark')) {
      let html = content.toString('utf-8');
      html = html.replace('<html lang="en">', '<html lang="en" class="dark">');
      html = html.replace('<body>', '<body class="dark">');
      content = Buffer.from(html, 'utf-8');
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch (err) {
    res.writeHead(404);
    res.end();
  }
});

server.listen(4194, async () => {
  console.log('Static server for screenshots running on port 4194');

  const targets = [
    {
      name: 'sales-list-desktop-light',
      url: 'http://localhost:4194/sales',
      width: 1440,
      height: 900,
    },
    {
      name: 'sales-list-desktop-dark',
      url: 'http://localhost:4194/sales?theme=dark',
      width: 1440,
      height: 900,
    },
    {
      name: 'sales-list-mobile-light',
      url: 'http://localhost:4194/sales',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-list-mobile-dark',
      url: 'http://localhost:4194/sales?theme=dark',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-create-desktop-light',
      url: 'http://localhost:4194/sales/invoices/new',
      width: 1440,
      height: 1000,
    },
    {
      name: 'sales-create-desktop-dark',
      url: 'http://localhost:4194/sales/invoices/new?theme=dark',
      width: 1440,
      height: 1000,
    },
    {
      name: 'sales-create-mobile-light',
      url: 'http://localhost:4194/sales/invoices/new',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-create-mobile-dark',
      url: 'http://localhost:4194/sales/invoices/new?theme=dark',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-view-desktop-light',
      url: 'http://localhost:4194/sales/invoices/inv-1',
      width: 1440,
      height: 1100,
    },
    {
      name: 'sales-view-desktop-dark',
      url: 'http://localhost:4194/sales/invoices/inv-1?theme=dark',
      width: 1440,
      height: 1100,
    },
    {
      name: 'sales-view-mobile-light',
      url: 'http://localhost:4194/sales/invoices/inv-1',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-view-mobile-dark',
      url: 'http://localhost:4194/sales/invoices/inv-1?theme=dark',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-public-desktop-light',
      url: 'http://localhost:4194/i/demo-share-token-12345',
      width: 1440,
      height: 1050,
    },
    {
      name: 'sales-public-desktop-dark',
      url: 'http://localhost:4194/i/demo-share-token-12345?theme=dark',
      width: 1440,
      height: 1050,
    },
    {
      name: 'sales-public-mobile-light',
      url: 'http://localhost:4194/i/demo-share-token-12345',
      width: 360,
      height: 780,
    },
    {
      name: 'sales-public-mobile-dark',
      url: 'http://localhost:4194/i/demo-share-token-12345?theme=dark',
      width: 360,
      height: 780,
    },
  ];

  for (const t of targets) {
    const outPath = path.join(OUTPUT_DIR, `${t.name}.png`);
    console.log(`Capturing ${t.name}...`);
    try {
      await execFileAsync(EDGE_PATH, [
        '--headless',
        '--disable-gpu',
        `--window-size=${t.width},${t.height}`,
        '--virtual-time-budget=2000',
        `--screenshot=${outPath}`,
        t.url,
      ]);
      console.log(`Saved ${outPath}`);
    } catch (e) {
      console.error(`Error capturing ${t.name}:`, e.message);
    }
  }

  server.close(() => {
    console.log('All screenshots captured successfully.');
    process.exit(0);
  });
});

