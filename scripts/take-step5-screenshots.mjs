import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIST_DIR = path.resolve('apps/app/dist');
const OUTPUT_DIR = path.resolve('docs/screenshots/step-5');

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

const PORT = 4174;
server.listen(PORT, async () => {
  console.log(`Preview server running at http://localhost:${PORT}`);

  const targets = [
    {
      name: 'signup-1440-light.png',
      url: `http://localhost:${PORT}/signup`,
      width: 1440,
      height: 900,
    },
    {
      name: 'signup-360-light.png',
      url: `http://localhost:${PORT}/signup`,
      width: 360,
      height: 800,
    },
    {
      name: 'signup-1440-dark.png',
      url: `http://localhost:${PORT}/signup?theme=dark`,
      width: 1440,
      height: 900,
    },
    {
      name: 'signup-360-dark.png',
      url: `http://localhost:${PORT}/signup?theme=dark`,
      width: 360,
      height: 800,
    },
    {
      name: 'onboarding-1440-light.png',
      url: `http://localhost:${PORT}/onboarding`,
      width: 1440,
      height: 900,
    },
    {
      name: 'onboarding-360-light.png',
      url: `http://localhost:${PORT}/onboarding`,
      width: 360,
      height: 800,
    },
    {
      name: 'onboarding-1440-dark.png',
      url: `http://localhost:${PORT}/onboarding?theme=dark`,
      width: 1440,
      height: 900,
    },
    {
      name: 'onboarding-360-dark.png',
      url: `http://localhost:${PORT}/onboarding?theme=dark`,
      width: 360,
      height: 800,
    },
    {
      name: 'dashboard-checklist-1440-light.png',
      url: `http://localhost:${PORT}/`,
      width: 1440,
      height: 900,
    },
    {
      name: 'dashboard-checklist-360-light.png',
      url: `http://localhost:${PORT}/`,
      width: 360,
      height: 800,
    },
  ];

  try {
    for (const t of targets) {
      const outPath = path.join(OUTPUT_DIR, t.name);
      console.log(`Capturing ${t.name} (${t.width}x${t.height})...`);
      await execFileAsync(EDGE_PATH, [
        '--headless=new',
        '--disable-gpu',
        `--window-size=${t.width},${t.height}`,
        '--virtual-time-budget=2000',
        `--screenshot=${outPath}`,
        t.url,
      ]);
      console.log(`Saved ${outPath}`);
    }
  } catch (err) {
    console.error('Error taking screenshots:', err);
  } finally {
    server.close();
    process.exit(0);
  }
});

