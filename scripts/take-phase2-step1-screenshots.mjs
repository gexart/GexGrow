import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIST_DIR = path.resolve('apps/app/dist');
const OUTPUT_DIR = path.resolve('docs/screenshots/phase2-step-1');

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

server.listen(4210, async () => {
  console.log('Static server for Phase 2 Step 1 screenshots running on port 4210');

  const targets = [
    {
      name: 'accounting-trial-balance-desktop-light',
      url: 'http://localhost:4210/accounting',
      width: 1440,
      height: 900,
    },
    {
      name: 'accounting-trial-balance-desktop-dark',
      url: 'http://localhost:4210/accounting?theme=dark',
      width: 1440,
      height: 900,
    },
    {
      name: 'accounting-vouchers-desktop',
      url: 'http://localhost:4210/accounting/vouchers',
      width: 1440,
      height: 900,
    },
    {
      name: 'accounting-bank-recon-desktop',
      url: 'http://localhost:4210/accounting/bank-recon',
      width: 1440,
      height: 900,
    },
    {
      name: 'accounting-mobile-360px',
      url: 'http://localhost:4210/accounting',
      width: 360,
      height: 780,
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
    console.log('Finished Phase 2 Step 1 screenshots.');
    process.exit(0);
  });
});

