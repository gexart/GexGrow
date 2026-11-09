import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIST_DIR = path.resolve('apps/admin/dist');
const OUTPUT_DIR = path.resolve('docs/screenshots/step-16');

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
  } catch {
    res.writeHead(404);
    res.end();
  }
});

server.listen(4206, async () => {
  console.log('Static server for Step 16 admin screenshots running on port 4206');

  const targets = [
    {
      name: 'admin-overview-desktop-light',
      url: 'http://localhost:4206/',
      width: 1440,
      height: 900,
    },
    {
      name: 'admin-overview-desktop-dark',
      url: 'http://localhost:4206/?theme=dark',
      width: 1440,
      height: 900,
    },
    {
      name: 'admin-businesses-desktop-light',
      url: 'http://localhost:4206/businesses',
      width: 1440,
      height: 900,
    },
    {
      name: 'admin-businesses-mobile-light',
      url: 'http://localhost:4206/businesses',
      width: 360,
      height: 780,
    },
    {
      name: 'admin-coupons-desktop-light',
      url: 'http://localhost:4206/coupons',
      width: 1440,
      height: 900,
    },
  ];

  for (const t of targets) {
    const outFile = path.join(OUTPUT_DIR, `${t.name}.png`);
    const args = [
      '--headless',
      '--disable-gpu',
      `--window-size=${t.width},${t.height}`,
      `--screenshot=${outFile}`,
      '--virtual-time-budget=2000',
      t.url,
    ];

    try {
      await execFileAsync(EDGE_PATH, args);
      console.log(`Saved screenshot: ${t.name}.png`);
    } catch (err) {
      console.error(`Failed to capture ${t.name}:`, err.message);
    }
  }

  server.close(() => {
    console.log('Finished Step 16 screenshots.');
    process.exit(0);
  });
});
