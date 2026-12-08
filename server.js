import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const INITIAL_VIEWS = 0;
const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', '7e-link-data')
  : path.join(__dirname, 'data');
const VIEWS_FILE = path.join(DATA_DIR, 'views.json');

function loadInitialViews() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(VIEWS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VIEWS_FILE, 'utf8'));
      if (parsed && typeof parsed.views === 'number' && Number.isFinite(parsed.views) && parsed.views >= 0) {
        return Math.floor(parsed.views);
      }
    }
    fs.writeFileSync(VIEWS_FILE, JSON.stringify({ views: INITIAL_VIEWS }) + '\n', 'utf8');
  } catch (err) {
    console.error('Failed to initialize view count store:', err);
  }
  return INITIAL_VIEWS;
}

let currentViews = loadInitialViews();
let writeChain = Promise.resolve();
const sseClients = new Set();

function persistViews(count) {
  const payload = JSON.stringify({ views: count }) + '\n';
  writeChain = writeChain
    .then(async () => {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const tmpFile = `${VIEWS_FILE}.tmp`;
      await fs.promises.writeFile(tmpFile, payload, 'utf8');
      await fs.promises.rename(tmpFile, VIEWS_FILE);
    })
    .catch((err) => {
      console.error('Failed to persist view count:', err);
    });
  return writeChain;
}

function broadcastViews() {
  const message = `data: ${JSON.stringify({ views: currentViews })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

const BLOCKED_STATIC_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/vercel.json',
  '/.env',
  '/.env.example'
]);

app.use((req, res, next) => {
  if (
    req.path === '/data' ||
    req.path.startsWith('/data/') ||
    req.path.startsWith('/.env') ||
    BLOCKED_STATIC_PATHS.has(req.path)
  ) {
    return res.status(404).end();
  }
  return next();
});

app.get('/api/views', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ views: currentViews });
});

app.post('/api/views/hit', async (req, res) => {
  currentViews += 1;
  const updated = currentViews;
  broadcastViews();
  await persistViews(updated);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ views: updated });
});

app.get('/api/views/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  sseClients.add(res);
  res.write(`data: ${JSON.stringify({ views: currentViews })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.use(express.static(__dirname));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

export default app;
