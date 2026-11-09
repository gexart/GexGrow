import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIST_DIR = path.resolve('apps/web/dist');
const OUTPUT_DIR = path.resolve('docs/screenshots/step-17');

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
  const [urlPath] = req.url.split('?');
  let cleanPath = urlPath;
  if (cleanPath.endsWith('/')) {
    cleanPath += 'index.html';
  } else if (!path.extname(cleanPath)) {
    cleanPath += '/index.html';
  }

  let filePath = path.join(DIST_DIR, cleanPath);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end();
  }
});

server.listen(4207, async () => {
  console.log('Static server for Step 17 web screenshots running on port 4207');

  const targets = [
    {
      name: 'marketing-home-desktop',
      url: 'http://localhost:4207/',
      width: 1440,
      height: 900,
    },
    {
      name: 'marketing-home-mobile',
      url: 'http://localhost:4207/',
      width: 360,
      height: 780,
    },
    {
      name: 'marketing-pricing-desktop',
      url: 'http://localhost:4207/pricing',
      width: 1440,
      height: 900,
    },
    {
      name: 'marketing-contact-desktop',
      url: 'http://localhost:4207/contact',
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
    console.log('Finished Step 17 screenshots.');
    process.exit(0);
  });
});
