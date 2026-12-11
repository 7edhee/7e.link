import express from 'express';
import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import compression from 'compression';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env file safely without overwriting platform Secrets
function loadLocalEnv() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!/^[A-Z0-9_]+$/i.test(key)) continue;
      if (
        process.env[key] === undefined ||
        process.env[key] === '' ||
        process.env[key] === 'https://' ||
        process.env[key] === 'http://'
      ) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.error('Failed to read local .env file:', err);
  }
}

loadLocalEnv();

const app = express();
app.set('trust proxy', 1);

// Gzip / Deflate Compression (bypasses SSE stream to avoid buffering)
app.use(
  compression({
    filter: (req, res) => {
      if (req.headers.accept === 'text/event-stream' || req.path === '/api/views/stream') {
        return false;
      }
      return compression.filter(req, res);
    }
  })
);

const PORT = Number(process.env.PORT) || 3000;

function normalizeAdminSlug(rawSlug) {
  const cleaned = String(rawSlug || '7e')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || '7e';
}

const ADMIN_SLUG = normalizeAdminSlug(process.env.ADMIN_ROUTE_SLUG);
const ADMIN_ROUTE_PATH = `/${ADMIN_SLUG}`;

const INITIAL_VIEWS = 0;
const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', '7e-link-data')
  : path.join(__dirname, 'data');
const VIEWS_FILE = path.join(DATA_DIR, 'views.json');
const SITE_DATA_FILE = path.join(DATA_DIR, 'site-data.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.trim()
    ? Buffer.from(process.env.ADMIN_SESSION_SECRET.trim(), 'utf8')
    : crypto.randomBytes(32);

const SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const activeSessions = new Map();

// Brute-force protection per IP
const AUTH_WINDOW_MS = 10 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 5;
const AUTH_LOCKOUT_MS = 60 * 1000;
const failedAttempts = new Map();

function createDefaultSiteData() {
  const now = new Date().toISOString();
  return {
    profile: {
      displayName: '7edhee',
      location: 'Toronto',
      quote: "Mix the Wock' up with my Sprite, turn it Gelonade.",
      discordUserId: '1143526996870180904',
      avatarUrl: 'assets/image/avatar.webp',
      featuredBadgeUrl: 'assets/image/featured-badge.webp',
      featuredBadgeLink: 'https://fraud.lol/wills'
    },
    about: {
      introHeading: 'who am I',
      introBody: 'Backend engineer based in Toronto.',
      aboutHeading: 'about me',
      aboutBody:
        'Developing custom APIs, workflow automation, and internal tooling in Rust, Go, and Python.',
      workHeading: 'what I do',
      workBody: 'Parsing, normalizing, and indexing raw data for fast search and retrieval.',
      focusHeading: 'focus',
      focusBody: 'Concurrency, worker queues, and database performance.',
      blocks: [
        { id: 'bio_1', heading: 'who am I', body: 'Backend engineer based in Toronto.' },
        {
          id: 'bio_2',
          heading: 'about me',
          body: 'Developing custom APIs, workflow automation, and internal tooling in Rust, Go, and Python.'
        },
        {
          id: 'bio_3',
          heading: 'what I do',
          body: 'Parsing, normalizing, and indexing raw data for fast search and retrieval.'
        },
        {
          id: 'bio_4',
          heading: 'focus',
          body: 'Concurrency, worker queues, and database performance.'
        }
      ],
      skills: [
        'Rust',
        'Go',
        'Python',
        'GraphQL',
        'gRPC',
        'PostgreSQL',
        'Kafka',
        'Docker',
        'Redis',
        'Kubernetes',
        'AWS'
      ]
    },
    languages: [
      { id: 'lang_rust', name: 'Rust', category: 'Language', icon: 'rust', visible: true },
      { id: 'lang_go', name: 'Go', category: 'Language', icon: 'go', visible: true },
      { id: 'lang_python', name: 'Python', category: 'Language', icon: 'python', visible: true },
      { id: 'lang_graphql', name: 'GraphQL', category: 'API', icon: 'graphql', visible: true },
      { id: 'lang_grpc', name: 'gRPC', category: 'API', icon: 'grpc', visible: true },
      { id: 'lang_postgres', name: 'PostgreSQL', category: 'Database', icon: 'postgresql', visible: true },
      { id: 'lang_kafka', name: 'Kafka', category: 'Messaging', icon: 'kafka', visible: true },
      { id: 'lang_docker', name: 'Docker', category: 'Infrastructure', icon: 'docker', visible: true },
      { id: 'lang_redis', name: 'Redis', category: 'Database', icon: 'redis', visible: true },
      { id: 'lang_k8s', name: 'Kubernetes', category: 'Infrastructure', icon: 'kubernetes', visible: true },
      { id: 'lang_aws', name: 'AWS', category: 'Cloud', icon: 'aws', visible: true }
    ],
    copy: {
      viewsLabel: 'views',
      viewsTooltip: 'Profile Views',
      scrollPrompt: 'Scroll for more',
      socialsHeading: 'socials',
      socialsSubtitle: 'Connect across platforms and repositories.',
      projectsHeading: 'projects',
      projectsSubtitle: 'High-performance infrastructure and backend systems.',
      projectLinkLabel: 'View Source',
      audioPanelTitle: 'Audio Controller',
      audioRandomBadge: 'Random On',
      discordOfflineText: 'currently offline',
      discordGuildTag: '7e'
    },
    socials: [
      {
        id: 'soc_github',
        platform: 'github',
        label: 'GitHub',
        handle: '@7edhee',
        url: 'https://github.com',
        visible: true
      },
      {
        id: 'soc_discord',
        platform: 'discord',
        label: 'Discord',
        handle: '@7edhee',
        url: 'https://discord.com',
        visible: true
      },
      {
        id: 'soc_youtube',
        platform: 'youtube',
        label: 'YouTube',
        handle: '@7edhee',
        url: 'https://youtube.com',
        visible: true
      },
      {
        id: 'soc_instagram',
        platform: 'instagram',
        label: 'Instagram',
        handle: '@7edhee',
        url: 'https://instagram.com',
        visible: true
      }
    ],
    projects: [
      {
        id: 'proj_nexusmq',
        title: 'NexusMQ',
        description:
          'High-throughput distributed message queue built in Rust with Zero-Copy Raft replication and sub-millisecond dispatch.',
        tags: ['Rust', 'Raft'],
        url: 'https://github.com',
        status: 'Published'
      },
      {
        id: 'proj_koracache',
        title: 'Kora Cache',
        description:
          'In-memory distributed key-value store featuring pipelined Tokio async networking and custom arena allocation.',
        tags: ['Go', 'Tokio'],
        url: 'https://github.com',
        status: 'Published'
      },
      {
        id: 'proj_pulsar',
        title: 'Pulsar Indexer',
        description:
          'Real-time log and event stream search engine utilizing inverted indices and lock-free ring buffers in Go.',
        tags: ['Go', 'Search'],
        url: 'https://github.com',
        status: 'Published'
      },
      {
        id: 'proj_sentinel',
        title: 'Sentinel Gateway',
        description:
          'Edge API gateway with distributed rate-limiting, mTLS termination, and dynamic service discovery.',
        tags: ['Rust', 'Proxy'],
        url: 'https://github.com',
        status: 'Published'
      }
    ],
    tracks: [
      {
        id: 'trk_eastbay',
        title: 'Eastbay',
        artist: 'SMOKEDOPE2016',
        tag: 'Hip Hop',
        src: 'assets/music/eastbay.mp3',
        enabled: true
      },
      {
        id: 'trk_dreams',
        title: 'Dreams',
        artist: 'Bensound',
        tag: 'Chill / Synth',
        src: 'assets/music/dreams.mp3',
        enabled: true
      },
      {
        id: 'trk_creative',
        title: 'Creative Minds',
        artist: 'Bensound',
        tag: 'Acoustic Beat',
        src: 'assets/music/creative-minds.mp3',
        enabled: true
      },
      {
        id: 'trk_energy',
        title: 'Energy',
        artist: 'Bensound',
        tag: 'Electronic',
        src: 'assets/music/energy.mp3',
        enabled: true
      }
    ],
    users: [
      {
        id: 'usr_owner',
        name: (process.env.ADMIN_NAME || '').trim() || '7edhee',
        handle: (process.env.ADMIN_HANDLE || '').trim() || '@7edhee',
        email: (process.env.ADMIN_EMAIL || '').trim() || 'admin@domain.local',
        role: 'Owner',
        status: 'Active',
        createdAt: now
      }
    ],
    settings: {
      pageTitle: '@7edhee',
      metaDescription:
        'Minimal monochrome profile for @7edhee — backend engineer, audio controller, and system architecture showcase.',
      videoBackgroundUrl: 'assets/video/nelliel.mp4',
      musicAutoplay: true,
      defaultVolume: 65,
      entranceAnimation: true,
      showViewCounter: true
    },
    integrations: {
      webhookUrl: '',
      webhookEvents: ['content.updated', 'user.changed', 'settings.updated'],
      lastWebhookStatus: null
    },
    activityLog: [
      {
        id: 'act_init',
        timestamp: now,
        action: 'system.init',
        target: 'site-data',
        summary: 'Initialized profile content and admin datastore'
      }
    ]
  };
}

let writeChain = Promise.resolve();

function atomicWriteJson(filePath, dataObj) {
  const payload = JSON.stringify(dataObj, null, 2) + '\n';
  writeChain = writeChain
    .then(async () => {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const tmpFile = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmpFile, payload, 'utf8');
      await fs.promises.rename(tmpFile, filePath);
    })
    .catch((err) => {
      console.error(`Failed to persist ${path.basename(filePath)}:`, err);
    });
  return writeChain;
}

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

function loadSiteData() {
  const defaults = createDefaultSiteData();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SITE_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SITE_DATA_FILE, 'utf8'));
      const aboutMerged = {
        ...defaults.about,
        ...(parsed.about || {}),
        skills: Array.isArray(parsed.about?.skills) ? parsed.about.skills : defaults.about.skills
      };
      if (!Array.isArray(aboutMerged.blocks)) {
        aboutMerged.blocks = [
          { id: 'bio_1', heading: aboutMerged.introHeading, body: aboutMerged.introBody },
          { id: 'bio_2', heading: aboutMerged.aboutHeading, body: aboutMerged.aboutBody },
          { id: 'bio_3', heading: aboutMerged.workHeading, body: aboutMerged.workBody },
          { id: 'bio_4', heading: aboutMerged.focusHeading, body: aboutMerged.focusBody }
        ].filter((b) => b.heading || b.body);
      }
      let languagesMerged = Array.isArray(parsed.languages) ? parsed.languages : null;
      if (!languagesMerged) {
        languagesMerged = defaults.languages;
      }
      const usersMerged = Array.isArray(parsed.users) ? parsed.users : defaults.users;
      const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim();
      const configuredAdminName = (process.env.ADMIN_NAME || '').trim();
      const configuredAdminHandle = (process.env.ADMIN_HANDLE || '').trim();
      const sanitizedUsers = usersMerged.map((u) => {
        if (u.id === 'usr_owner' || u.role === 'Owner') {
          let email = u.email;
          if (configuredAdminEmail) {
            email = configuredAdminEmail;
          } else if (!email || !email.includes('@')) {
            email = 'admin@domain.local';
          }
          const name = configuredAdminName || u.name;
          const handle = configuredAdminHandle || u.handle;
          return { ...u, name, handle, email };
        }
        return u;
      });
      return {
        profile: { ...defaults.profile, ...(parsed.profile || {}) },
        about: aboutMerged,
        languages: languagesMerged,
        copy: { ...defaults.copy, ...(parsed.copy || {}) },
        socials: Array.isArray(parsed.socials) ? parsed.socials : defaults.socials,
        projects: Array.isArray(parsed.projects) ? parsed.projects : defaults.projects,
        tracks: Array.isArray(parsed.tracks) ? parsed.tracks : defaults.tracks,
        users: sanitizedUsers,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        integrations: { ...defaults.integrations, ...(parsed.integrations || {}) },
        activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : defaults.activityLog
      };
    }
    fs.writeFileSync(SITE_DATA_FILE, JSON.stringify(defaults, null, 2) + '\n', 'utf8');
  } catch (err) {
    console.error('Failed to initialize site data store:', err);
  }
  return defaults;
}

const DEFAULT_ADMIN_AUTH = {
  salt: '2b5daaf1f0d41ccf8930304c577deb12',
  hash: 'dfe4537b6c7803a824aebe97dce6f168f3fd8bd72d494778008e2bfb6770f08a1ccea7837f15fa50dea5adcc1a5ab3dad95310ecfbff80c836aa76b5c86902c8',
  updatedAt: '2026-12-11T11:53:22.304Z'
};

function loadClaimedAuth() {
  try {
    if (fs.existsSync(ADMIN_AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8'));
      if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load admin auth store:', err);
  }
  return DEFAULT_ADMIN_AUTH;
}

let currentViews = loadInitialViews();
let siteData = loadSiteData();
let claimedAuth = loadClaimedAuth();
const sseClients = new Set();

function persistViews(count) {
  return atomicWriteJson(VIEWS_FILE, { views: count });
}

function persistSiteData() {
  return atomicWriteJson(SITE_DATA_FILE, siteData);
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

function addActivity(action, target, summary) {
  const entry = {
    id: `act_${crypto.randomBytes(5).toString('hex')}`,
    timestamp: new Date().toISOString(),
    action,
    target,
    summary
  };
  siteData.activityLog.unshift(entry);
  if (siteData.activityLog.length > 50) {
    siteData.activityLog = siteData.activityLog.slice(0, 50);
  }
}

// ---- Security & Validation Helpers ----
function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function safeEqualStrings(a, b) {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPasscodeScrypt(passcode, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyClaimedPasscode(passcode, record) {
  if (!record || !record.salt || !record.hash) return false;
  const derivedHex = crypto.scryptSync(passcode, record.salt, 64).toString('hex');
  const bufA = Buffer.from(derivedHex, 'hex');
  const bufB = Buffer.from(record.hash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvPasscode() {
  const val = process.env.ADMIN_PASSCODE;
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

function getEnvApiToken() {
  const val = process.env.ADMIN_API_TOKEN;
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

function getEnvWebhookUrl() {
  const val = process.env.ADMIN_WEBHOOK_URL;
  if (typeof val === 'string' && val.trim().length > 0) {
    const trimmed = val.trim();
    if (
      trimmed !== 'https://' &&
      trimmed !== 'http://' &&
      (trimmed.startsWith('https://') || trimmed.startsWith('http://'))
    ) {
      return trimmed;
    }
  }
  return '';
}

function getAuthMode() {
  if (getEnvPasscode()) return 'env';
  if (claimedAuth) return 'claimed';
  return 'setup';
}

function createSessionToken() {
  const now = Date.now();
  const payload = {
    sid: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + SESSION_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const token = `${encoded}.${sig}`;

  // Prune expired sessions
  for (const [sid, exp] of activeSessions.entries()) {
    if (exp <= now) activeSessions.delete(sid);
  }
  if (activeSessions.size >= 100) {
    const oldestKey = activeSessions.keys().next().value;
    if (oldestKey) activeSessions.delete(oldestKey);
  }
  activeSessions.set(payload.sid, payload.exp);
  return { token, expiresAt: payload.exp };
}

function verifySessionToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || !payload.sid || typeof payload.exp !== 'number') return null;
    if (Date.now() > payload.exp) {
      activeSessions.delete(payload.sid);
      return null;
    }
    if (!activeSessions.has(payload.sid)) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const altHeader = req.headers['x-admin-token'];
  if (typeof altHeader === 'string' && altHeader.trim()) {
    return altHeader.trim();
  }
  return '';
}

function isAuthorizedAdminRequest(req) {
  const token = extractBearerToken(req);
  if (!token) return { ok: false };
  const session = verifySessionToken(token);
  if (session) return { ok: true, type: 'session', sid: session.sid };
  const apiToken = getEnvApiToken();
  if (apiToken && safeEqualStrings(token, apiToken)) {
    return { ok: true, type: 'api_token' };
  }
  return { ok: false };
}

function requireAdminAuth(req, res, next) {
  const result = isAuthorizedAdminRequest(req);
  if (!result.ok) {
    return res.status(401).json({ error: 'Authentication required. Unlock the admin console first.' });
  }
  req.adminAuth = result;
  return next();
}

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return { allowed: true };
  if (entry.lockUntil && entry.lockUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.lockUntil - now) / 1000))
    };
  }
  if (now - entry.firstAt > AUTH_WINDOW_MS) {
    failedAttempts.delete(ip);
    return { allowed: true };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now - entry.firstAt > AUTH_WINDOW_MS) {
    failedAttempts.set(ip, { count: 1, firstAt: now, lockUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= AUTH_MAX_ATTEMPTS) {
    entry.lockUntil = now + AUTH_LOCKOUT_MS;
    entry.count = 0;
  }
}

function sanitizeText(val, maxLen = 300) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeUrl(raw, { allowRelative = true } = {}) {
  const trimmed = sanitizeText(raw, 500);
  if (!trimmed) return '';
  if (allowRelative && (trimmed.startsWith('assets/') || trimmed.startsWith('/'))) {
    if (trimmed.startsWith('//')) return '';
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80')) return true;
    return false;
  }
  return true;
}

async function validateOutboundWebhookUrl(rawUrl) {
  const trimmed = sanitizeText(rawUrl, 500);
  if (!trimmed) return { ok: false, error: 'Webhook URL is empty.' };
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid webhook URL format.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Webhook URL must use http: or https:.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, error: 'Private or local webhook hosts are not allowed.' };
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, error: 'Private or loopback IP addresses are not allowed.' };
    }
    return { ok: true, url: parsed.toString() };
  }
  try {
    const records = await dns.promises.lookup(host, { all: true });
    if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
      return { ok: false, error: 'Webhook hostname resolves to a restricted address.' };
    }
  } catch {
    return { ok: false, error: 'Unable to resolve webhook hostname.' };
  }
  return { ok: true, url: parsed.toString() };
}

async function dispatchWebhookEvent(eventName, payloadData) {
  const envUrl = getEnvWebhookUrl();
  const targetUrl = envUrl || siteData.integrations.webhookUrl;
  if (!targetUrl) return null;
  if (!envUrl && !siteData.integrations.webhookEvents.includes(eventName)) {
    return null;
  }
  const check = await validateOutboundWebhookUrl(targetUrl);
  if (!check.ok) {
    siteData.integrations.lastWebhookStatus = {
      timestamp: new Date().toISOString(),
      event: eventName,
      ok: false,
      statusCode: 0,
      message: check.error
    };
    return siteData.integrations.lastWebhookStatus;
  }

  const isDiscord =
    check.url.includes('discord.com/api/webhooks') ||
    check.url.includes('discordapp.com/api/webhooks');

  let payloadObject;
  if (isDiscord) {
    let summaryText = `Admin action dispatched event: ${eventName}`;
    const fields = [
      { name: 'Event', value: `\`${eventName}\``, inline: true }
    ];

    if (payloadData && payloadData.message) {
      summaryText = String(payloadData.message);
    } else if (payloadData && payloadData.section) {
      fields.push({ name: 'Section', value: `\`${payloadData.section}\``, inline: true });
      if (payloadData.action) {
        fields.push({ name: 'Action', value: `\`${payloadData.action}\``, inline: true });
      }
      if (payloadData.item && (payloadData.item.title || payloadData.item.name)) {
        fields.push({
          name: 'Item',
          value: String(payloadData.item.title || payloadData.item.name),
          inline: true
        });
      }
    } else if (payloadData && payloadData.user) {
      fields.push({
        name: 'User',
        value: `${payloadData.user.name || 'User'} (${payloadData.user.role || 'Member'})`,
        inline: true
      });
    }

    payloadObject = {
      username: 'Portfolio Admin',
      content: `**[Portfolio Notification]** Event \`${eventName}\``,
      embeds: [
        {
          title: `Admin Event: ${eventName}`,
          description: summaryText,
          color: 0x111111,
          fields,
          timestamp: new Date().toISOString(),
          footer: { text: 'Portfolio Admin Webhook' }
        }
      ]
    };
  } else {
    payloadObject = {
      event: eventName,
      timestamp: new Date().toISOString(),
      data: payloadData
    };
  }

  const body = JSON.stringify(payloadObject);
  const webhookSecret =
    process.env.ADMIN_WEBHOOK_SECRET && process.env.ADMIN_WEBHOOK_SECRET.trim()
      ? process.env.ADMIN_WEBHOOK_SECRET.trim()
      : SESSION_SECRET;
  const sig = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');
  const start = Date.now();
  try {
    const resp = await fetch(check.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': '7edhee-Admin-Webhook/1.0',
        'X-Webhook-Event': eventName,
        'X-Webhook-Signature': `sha256=${sig}`
      },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(5000)
    });
    const statusRecord = {
      timestamp: new Date().toISOString(),
      event: eventName,
      ok: resp.ok,
      statusCode: resp.status,
      latencyMs: Date.now() - start,
      message: resp.ok ? 'Delivered' : `HTTP ${resp.status}`
    };
    siteData.integrations.lastWebhookStatus = statusRecord;
    await persistSiteData();
    return statusRecord;
  } catch (err) {
    const statusRecord = {
      timestamp: new Date().toISOString(),
      event: eventName,
      ok: false,
      statusCode: 0,
      latencyMs: Date.now() - start,
      message: err?.message || 'Request failed'
    };
    siteData.integrations.lastWebhookStatus = statusRecord;
    await persistSiteData();
    return statusRecord;
  }
}

app.use(express.json({ limit: '256kb' }));

// Block sensitive / internal files from static exposure
const BLOCKED_STATIC_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/vercel.json',
  '/.env',
  '/.env.example',
  '/.gitignore',
  '/admin.html'
]);

app.use((req, res, next) => {
  if (
    req.path === '/data' ||
    req.path.startsWith('/data/') ||
    req.path.startsWith('/.env') ||
    req.path.startsWith('/.git') ||
    req.path.startsWith('/.aistudio') ||
    BLOCKED_STATIC_PATHS.has(req.path)
  ) {
    return res.status(404).end();
  }
  return next();
});

// ---- Public Profile & Viewership Routes ----
async function recordViewHit(req, res) {
  currentViews += 1;
  const updated = currentViews;
  broadcastViews();
  await persistViews(updated);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ views: updated });
}

app.get('/api/views', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ views: currentViews });
});

app.post('/api/views', recordViewHit);
app.post('/api/views/hit', recordViewHit);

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

app.get('/api/site', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    profile: siteData.profile,
    about: siteData.about,
    languages: (siteData.languages || []).filter((l) => l.visible !== false),
    copy: siteData.copy,
    socials: siteData.socials.filter((s) => s.visible !== false),
    projects: siteData.projects.filter((p) => p.status !== 'Draft'),
    tracks: siteData.tracks.filter((t) => t.enabled !== false),
    settings: siteData.settings
  });
});

// ---- Admin Authentication Routes ----
app.get('/api/admin/auth/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const authCheck = isAuthorizedAdminRequest(req);
  const authMode = getAuthMode();
  const preloadEnabled = process.env.ADMIN_PRELOAD_PASSCODE !== 'false';
  const preloadedPasscode = preloadEnabled ? (getEnvPasscode() || '') : '';
  res.json({
    authenticated: authCheck.ok,
    setupRequired: authMode === 'setup',
    authSource: authMode,
    preloadedPasscode
  });
});

app.post('/api/admin/auth/setup', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Too many attempts. Try again in ${limit.retryAfterSeconds}s.`,
      retryAfterSeconds: limit.retryAfterSeconds
    });
  }

  if (getEnvPasscode()) {
    return res.status(409).json({
      error: 'Admin passcode is already managed via server environment configuration.'
    });
  }
  if (claimedAuth) {
    return res.status(409).json({
      error: 'Admin passcode is already configured. Please unlock using your passcode.'
    });
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 6 || passcode.length > 128) {
    return res.status(400).json({ error: 'Passcode must be between 6 and 128 characters.' });
  }

  const { salt, hash } = hashPasscodeScrypt(passcode);
  claimedAuth = { salt, hash, createdAt: new Date().toISOString() };
  await atomicWriteJson(ADMIN_AUTH_FILE, claimedAuth);

  failedAttempts.delete(ip);
  addActivity('auth.setup', 'admin-lock', 'Initial admin passcode claimed');
  await persistSiteData();

  const { token, expiresAt } = createSessionToken();
  return res.status(201).json({ token, expiresAt, authSource: 'claimed' });
});

app.post('/api/admin/auth/unlock', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s.`,
      retryAfterSeconds: limit.retryAfterSeconds
    });
  }

  const authMode = getAuthMode();
  if (authMode === 'setup') {
    return res.status(409).json({
      error: 'No passcode has been configured yet. Complete initial setup first.',
      setupRequired: true
    });
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode) {
    return res.status(400).json({ error: 'Passcode is required.' });
  }

  let valid = false;
  if (authMode === 'env') {
    valid = safeEqualStrings(passcode, getEnvPasscode());
  } else if (authMode === 'claimed') {
    valid = verifyClaimedPasscode(passcode, claimedAuth);
  }

  if (!valid) {
    recordFailedAttempt(ip);
    const updatedLimit = checkRateLimit(ip);
    if (!updatedLimit.allowed) {
      return res.status(429).json({
        error: `Too many failed attempts. Locked for ${updatedLimit.retryAfterSeconds}s.`,
        retryAfterSeconds: updatedLimit.retryAfterSeconds
      });
    }
    return res.status(401).json({ error: 'Invalid passcode.' });
  }

  failedAttempts.delete(ip);
  addActivity('auth.unlock', 'admin-console', 'Admin console unlocked');
  await persistSiteData();

  const { token, expiresAt } = createSessionToken();
  return res.json({ token, expiresAt, authSource: authMode });
});

app.post('/api/admin/auth/lock', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.adminAuth?.sid) {
    activeSessions.delete(req.adminAuth.sid);
  }
  addActivity('auth.lock', 'admin-console', 'Admin console locked');
  await persistSiteData();
  res.json({ locked: true });
});

app.post('/api/admin/auth/change-passcode', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (getEnvPasscode()) {
    return res.status(400).json({
      error: 'Passcode is controlled by ADMIN_PASSCODE in your server environment (.env).'
    });
  }
  const currentPasscode = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode.trim() : '';
  const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';

  if (!claimedAuth || !verifyClaimedPasscode(currentPasscode, claimedAuth)) {
    return res.status(401).json({ error: 'Current passcode is incorrect.' });
  }
  if (newPasscode.length < 6 || newPasscode.length > 128) {
    return res.status(400).json({ error: 'New passcode must be between 6 and 128 characters.' });
  }

  const { salt, hash } = hashPasscodeScrypt(newPasscode);
  claimedAuth = { salt, hash, createdAt: claimedAuth.createdAt, updatedAt: new Date().toISOString() };
  await atomicWriteJson(ADMIN_AUTH_FILE, claimedAuth);

  addActivity('auth.rotate', 'admin-lock', 'Updated claimed admin passcode');
  await persistSiteData();
  res.json({ updated: true });
});

// ---- Protected Admin CRUD & Tooling Routes ----
app.get('/api/admin/overview', requireAdminAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const envWebhookConfigured = Boolean(getEnvWebhookUrl());
  res.json({
    views: currentViews,
    siteData: {
      ...siteData,
      integrations: {
        webhookUrl: envWebhookConfigured ? '' : siteData.integrations.webhookUrl,
        webhookEvents: siteData.integrations.webhookEvents,
        lastWebhookStatus: siteData.integrations.lastWebhookStatus,
        envWebhookConfigured
      }
    },
    envStatus: {
      authSource: getAuthMode(),
      hasEnvPasscode: Boolean(getEnvPasscode()),
      hasEnvApiToken: Boolean(getEnvApiToken()),
      hasEnvWebhook: envWebhookConfigured,
      adminPath: ADMIN_ROUTE_PATH
    }
  });
});

app.put('/api/admin/profile', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const profileIn = body.profile || {};
  const aboutIn = body.about || {};
  const copyIn = body.copy || {};

  const displayName = sanitizeText(profileIn.displayName, 60);
  if (!displayName) {
    return res.status(400).json({ error: 'Display name is required.' });
  }

  const avatarUrl = sanitizeUrl(profileIn.avatarUrl, { allowRelative: true });
  const featuredBadgeUrl = sanitizeUrl(profileIn.featuredBadgeUrl, { allowRelative: true });
  const featuredBadgeLink = sanitizeUrl(profileIn.featuredBadgeLink, { allowRelative: false });

  siteData.profile = {
    displayName,
    location: sanitizeText(profileIn.location, 80) || siteData.profile.location,
    quote: sanitizeText(profileIn.quote, 200),
    discordUserId: sanitizeText(profileIn.discordUserId, 40).replace(/[^0-9]/g, '') || siteData.profile.discordUserId,
    avatarUrl: avatarUrl || siteData.profile.avatarUrl,
    featuredBadgeUrl: featuredBadgeUrl || siteData.profile.featuredBadgeUrl,
    featuredBadgeLink: featuredBadgeLink || siteData.profile.featuredBadgeLink
  };

  let blocks = siteData.about.blocks || [];
  if (Array.isArray(aboutIn.blocks)) {
    blocks = aboutIn.blocks
      .map((b, i) => ({
        id: sanitizeText(b?.id, 40) || `bio_${i + 1}`,
        heading: sanitizeText(b?.heading, 60),
        body: sanitizeText(b?.body, 400)
      }))
      .filter((b) => b.heading || b.body)
      .slice(0, 12);
  } else {
    blocks = [
      { id: 'bio_1', heading: sanitizeText(aboutIn.introHeading, 40) || 'who am I', body: sanitizeText(aboutIn.introBody, 280) },
      { id: 'bio_2', heading: sanitizeText(aboutIn.aboutHeading, 40) || 'about me', body: sanitizeText(aboutIn.aboutBody, 400) },
      { id: 'bio_3', heading: sanitizeText(aboutIn.workHeading, 40) || 'what I do', body: sanitizeText(aboutIn.workBody, 280) },
      { id: 'bio_4', heading: sanitizeText(aboutIn.focusHeading, 40) || 'focus', body: sanitizeText(aboutIn.focusBody, 280) }
    ].filter((b) => b.heading || b.body);
  }

  const skillsRaw = Array.isArray(aboutIn.skills)
    ? aboutIn.skills
    : typeof aboutIn.skills === 'string'
      ? aboutIn.skills.split(',')
      : (siteData.languages || []).filter((l) => l.visible !== false).map((l) => l.name);

  const cleanSkills = skillsRaw
    .map((s) => sanitizeText(String(s), 40))
    .filter(Boolean)
    .slice(0, 32);

  siteData.about = {
    introHeading: blocks[0]?.heading || 'who am I',
    introBody: blocks[0]?.body || '',
    aboutHeading: blocks[1]?.heading || 'about me',
    aboutBody: blocks[1]?.body || '',
    workHeading: blocks[2]?.heading || 'what I do',
    workBody: blocks[2]?.body || '',
    focusHeading: blocks[3]?.heading || 'focus',
    focusBody: blocks[3]?.body || '',
    blocks,
    skills: cleanSkills
  };

  if (body.copy) {
    siteData.copy = {
      viewsLabel: sanitizeText(copyIn.viewsLabel, 40) || 'views',
      viewsTooltip: sanitizeText(copyIn.viewsTooltip, 60) || 'Profile Views',
      scrollPrompt: sanitizeText(copyIn.scrollPrompt, 60) || 'Scroll for more',
      socialsHeading: sanitizeText(copyIn.socialsHeading, 60) || 'socials',
      socialsSubtitle: sanitizeText(copyIn.socialsSubtitle, 200) || '',
      projectsHeading: sanitizeText(copyIn.projectsHeading, 60) || 'projects',
      projectsSubtitle: sanitizeText(copyIn.projectsSubtitle, 200) || '',
      projectLinkLabel: sanitizeText(copyIn.projectLinkLabel, 40) || 'View Source',
      audioPanelTitle: sanitizeText(copyIn.audioPanelTitle, 50) || 'Audio Controller',
      audioRandomBadge: sanitizeText(copyIn.audioRandomBadge, 30) || 'Random On',
      discordOfflineText: sanitizeText(copyIn.discordOfflineText, 60) || 'currently offline',
      discordGuildTag: sanitizeText(copyIn.discordGuildTag, 16) || '7e'
    };
  }

  addActivity('content.updated', 'site-copy-bio', `Updated website copy & bio for ${siteData.profile.displayName}`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'profile', profile: siteData.profile, copy: siteData.copy });
  res.json({ profile: siteData.profile, about: siteData.about, copy: siteData.copy });
});

// Programming Languages & Stack CRUD
const ALLOWED_LANG_CATEGORIES = new Set(['Language', 'Framework', 'API', 'Database', 'Messaging', 'Infrastructure', 'Cloud', 'Tool']);

function syncSkillsFromLanguages() {
  siteData.about.skills = siteData.languages.filter((l) => l.visible !== false).map((l) => l.name);
}

app.post('/api/admin/languages', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const name = sanitizeText(req.body?.name, 40);
  const category = ALLOWED_LANG_CATEGORIES.has(req.body?.category) ? req.body.category : 'Language';
  const icon = sanitizeText(req.body?.icon, 40).toLowerCase() || name.toLowerCase();
  const visible = req.body?.visible !== false;

  if (!name) {
    return res.status(400).json({ error: 'Language or technology name is required.' });
  }

  const language = {
    id: `lang_${crypto.randomBytes(5).toString('hex')}`,
    name,
    category,
    icon,
    visible
  };
  siteData.languages.push(language);
  syncSkillsFromLanguages();
  addActivity('language.created', language.id, `Added programming language "${language.name}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'languages', action: 'create', item: language });
  res.status(201).json({ language });
});

app.put('/api/admin/languages/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.languages.findIndex((l) => l.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Language entry not found.' });

  const name = sanitizeText(req.body?.name, 40);
  const category = ALLOWED_LANG_CATEGORIES.has(req.body?.category) ? req.body.category : siteData.languages[idx].category;
  const icon = sanitizeText(req.body?.icon, 40).toLowerCase() || name.toLowerCase();
  const visible = req.body?.visible !== false;

  if (!name) {
    return res.status(400).json({ error: 'Language or technology name is required.' });
  }

  siteData.languages[idx] = { ...siteData.languages[idx], name, category, icon, visible };
  syncSkillsFromLanguages();
  addActivity('language.updated', req.params.id, `Updated programming language "${name}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'languages', action: 'update', item: siteData.languages[idx] });
  res.json({ language: siteData.languages[idx] });
});

app.delete('/api/admin/languages/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.languages.findIndex((l) => l.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Language entry not found.' });

  const [removed] = siteData.languages.splice(idx, 1);
  syncSkillsFromLanguages();
  addActivity('language.deleted', req.params.id, `Removed programming language "${removed.name}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'languages', action: 'delete', id: removed.id });
  res.json({ deleted: true, id: removed.id });
});

// Projects CRUD
app.post('/api/admin/projects', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const title = sanitizeText(req.body?.title, 80);
  const description = sanitizeText(req.body?.description, 400);
  const url = sanitizeUrl(req.body?.url, { allowRelative: false });
  const status = req.body?.status === 'Draft' ? 'Draft' : 'Published';
  const tagsRaw = Array.isArray(req.body?.tags)
    ? req.body.tags
    : typeof req.body?.tags === 'string'
      ? req.body.tags.split(',')
      : [];
  const tags = tagsRaw.map((t) => sanitizeText(String(t), 30)).filter(Boolean).slice(0, 6);

  if (!title || !description || !url) {
    return res.status(400).json({ error: 'Title, description, and a valid http/https URL are required.' });
  }

  const project = {
    id: `proj_${crypto.randomBytes(5).toString('hex')}`,
    title,
    description,
    tags,
    url,
    status
  };
  siteData.projects.push(project);
  addActivity('project.created', project.id, `Created project "${project.title}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'projects', action: 'create', item: project });
  res.status(201).json({ project });
});

app.put('/api/admin/projects/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.projects.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Project not found.' });

  const title = sanitizeText(req.body?.title, 80);
  const description = sanitizeText(req.body?.description, 400);
  const url = sanitizeUrl(req.body?.url, { allowRelative: false });
  const status = req.body?.status === 'Draft' ? 'Draft' : 'Published';
  const tagsRaw = Array.isArray(req.body?.tags)
    ? req.body.tags
    : typeof req.body?.tags === 'string'
      ? req.body.tags.split(',')
      : [];
  const tags = tagsRaw.map((t) => sanitizeText(String(t), 30)).filter(Boolean).slice(0, 6);

  if (!title || !description || !url) {
    return res.status(400).json({ error: 'Title, description, and a valid http/https URL are required.' });
  }

  siteData.projects[idx] = {
    ...siteData.projects[idx],
    title,
    description,
    tags,
    url,
    status
  };
  addActivity('project.updated', req.params.id, `Updated project "${title}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'projects', action: 'update', item: siteData.projects[idx] });
  res.json({ project: siteData.projects[idx] });
});

app.delete('/api/admin/projects/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.projects.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Project not found.' });

  const [removed] = siteData.projects.splice(idx, 1);
  addActivity('project.deleted', req.params.id, `Deleted project "${removed.title}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'projects', action: 'delete', id: removed.id });
  res.json({ deleted: true, id: removed.id });
});

// Socials CRUD
const ALLOWED_PLATFORMS = new Set(['github', 'discord', 'youtube', 'instagram', 'x', 'website', 'email']);

app.post('/api/admin/socials', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const platform = ALLOWED_PLATFORMS.has(req.body?.platform) ? req.body.platform : 'website';
  const label = sanitizeText(req.body?.label, 40);
  const handle = sanitizeText(req.body?.handle, 80);
  const url = sanitizeUrl(req.body?.url, { allowRelative: false });
  const visible = req.body?.visible !== false;

  if (!label || !handle || !url) {
    return res.status(400).json({ error: 'Label, handle, and a valid URL are required.' });
  }

  const social = {
    id: `soc_${crypto.randomBytes(5).toString('hex')}`,
    platform,
    label,
    handle,
    url,
    visible
  };
  siteData.socials.push(social);
  addActivity('social.created', social.id, `Added social link "${label}" (${handle})`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'socials', action: 'create', item: social });
  res.status(201).json({ social });
});

app.put('/api/admin/socials/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.socials.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Social link not found.' });

  const platform = ALLOWED_PLATFORMS.has(req.body?.platform) ? req.body.platform : siteData.socials[idx].platform;
  const label = sanitizeText(req.body?.label, 40);
  const handle = sanitizeText(req.body?.handle, 80);
  const url = sanitizeUrl(req.body?.url, { allowRelative: false });
  const visible = req.body?.visible !== false;

  if (!label || !handle || !url) {
    return res.status(400).json({ error: 'Label, handle, and a valid URL are required.' });
  }

  siteData.socials[idx] = { ...siteData.socials[idx], platform, label, handle, url, visible };
  addActivity('social.updated', req.params.id, `Updated social link "${label}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'socials', action: 'update', item: siteData.socials[idx] });
  res.json({ social: siteData.socials[idx] });
});

app.delete('/api/admin/socials/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.socials.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Social link not found.' });

  const [removed] = siteData.socials.splice(idx, 1);
  addActivity('social.deleted', req.params.id, `Removed social link "${removed.label}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'socials', action: 'delete', id: removed.id });
  res.json({ deleted: true, id: removed.id });
});

// Music Tracks CRUD
app.post('/api/admin/tracks', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const title = sanitizeText(req.body?.title, 80);
  const artist = sanitizeText(req.body?.artist, 80);
  const tag = sanitizeText(req.body?.tag, 30) || 'Audio';
  const src = sanitizeUrl(req.body?.src, { allowRelative: true });
  const enabled = req.body?.enabled !== false;

  if (!title || !artist || !src) {
    return res.status(400).json({ error: 'Title, artist, and a valid audio path or URL are required.' });
  }

  const track = {
    id: `trk_${crypto.randomBytes(5).toString('hex')}`,
    title,
    artist,
    tag,
    src,
    enabled
  };
  siteData.tracks.push(track);
  addActivity('track.created', track.id, `Added track "${title}" by ${artist}`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'tracks', action: 'create', item: track });
  res.status(201).json({ track });
});

app.put('/api/admin/tracks/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.tracks.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Track not found.' });

  const title = sanitizeText(req.body?.title, 80);
  const artist = sanitizeText(req.body?.artist, 80);
  const tag = sanitizeText(req.body?.tag, 30) || 'Audio';
  const src = sanitizeUrl(req.body?.src, { allowRelative: true });
  const enabled = req.body?.enabled !== false;

  if (!title || !artist || !src) {
    return res.status(400).json({ error: 'Title, artist, and a valid audio path or URL are required.' });
  }

  siteData.tracks[idx] = { ...siteData.tracks[idx], title, artist, tag, src, enabled };
  addActivity('track.updated', req.params.id, `Updated track "${title}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'tracks', action: 'update', item: siteData.tracks[idx] });
  res.json({ track: siteData.tracks[idx] });
});

app.delete('/api/admin/tracks/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.tracks.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Track not found.' });

  const [removed] = siteData.tracks.splice(idx, 1);
  addActivity('track.deleted', req.params.id, `Deleted track "${removed.title}"`);
  await persistSiteData();
  dispatchWebhookEvent('content.updated', { section: 'tracks', action: 'delete', id: removed.id });
  res.json({ deleted: true, id: removed.id });
});

// Users CRUD
const ALLOWED_ROLES = new Set(['Owner', 'Editor', 'Viewer']);
const ALLOWED_USER_STATUS = new Set(['Active', 'Suspended']);

app.post('/api/admin/users', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const name = sanitizeText(req.body?.name, 60);
  const handle = sanitizeText(req.body?.handle, 60);
  const email = sanitizeText(req.body?.email, 120);
  const role = ALLOWED_ROLES.has(req.body?.role) ? req.body.role : 'Viewer';
  const status = ALLOWED_USER_STATUS.has(req.body?.status) ? req.body.status : 'Active';

  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Name and a valid email address are required.' });
  }

  const user = {
    id: `usr_${crypto.randomBytes(5).toString('hex')}`,
    name,
    handle: handle || `@${name.toLowerCase().replace(/\s+/g, '')}`,
    email,
    role,
    status,
    createdAt: new Date().toISOString()
  };
  siteData.users.push(user);
  addActivity('user.created', user.id, `Added user ${user.name} (${user.role})`);
  await persistSiteData();
  dispatchWebhookEvent('user.changed', { action: 'create', user });
  res.status(201).json({ user });
});

app.put('/api/admin/users/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });

  const name = sanitizeText(req.body?.name, 60);
  const handle = sanitizeText(req.body?.handle, 60);
  const email = sanitizeText(req.body?.email, 120);
  const role = ALLOWED_ROLES.has(req.body?.role) ? req.body.role : siteData.users[idx].role;
  const status = ALLOWED_USER_STATUS.has(req.body?.status) ? req.body.status : siteData.users[idx].status;

  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Name and a valid email address are required.' });
  }

  siteData.users[idx] = {
    ...siteData.users[idx],
    name,
    handle: handle || siteData.users[idx].handle,
    email,
    role,
    status
  };
  addActivity('user.updated', req.params.id, `Updated user ${name} (${role} · ${status})`);
  await persistSiteData();
  dispatchWebhookEvent('user.changed', { action: 'update', user: siteData.users[idx] });
  res.json({ user: siteData.users[idx] });
});

app.delete('/api/admin/users/:id', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const idx = siteData.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });

  const [removed] = siteData.users.splice(idx, 1);
  addActivity('user.deleted', req.params.id, `Removed user ${removed.name}`);
  await persistSiteData();
  dispatchWebhookEvent('user.changed', { action: 'delete', id: removed.id });
  res.json({ deleted: true, id: removed.id });
});

// Settings & View Counter Controls
app.put('/api/admin/settings', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};

  const pageTitle = sanitizeText(body.pageTitle, 80) || '@7edhee';
  const metaDescription = sanitizeText(body.metaDescription, 280);
  const videoBackgroundUrl = sanitizeUrl(body.videoBackgroundUrl, { allowRelative: true }) || siteData.settings.videoBackgroundUrl;
  const defaultVolume = Number.isFinite(Number(body.defaultVolume))
    ? Math.max(0, Math.min(100, Math.round(Number(body.defaultVolume))))
    : siteData.settings.defaultVolume;

  siteData.settings = {
    pageTitle,
    metaDescription,
    videoBackgroundUrl,
    musicAutoplay: Boolean(body.musicAutoplay),
    defaultVolume,
    entranceAnimation: body.entranceAnimation !== false,
    showViewCounter: body.showViewCounter !== false
  };

  if (body.viewsOverride !== undefined && body.viewsOverride !== null && body.viewsOverride !== '') {
    const parsedViews = Number(body.viewsOverride);
    if (Number.isFinite(parsedViews) && parsedViews >= 0) {
      currentViews = Math.floor(parsedViews);
      broadcastViews();
      await persistViews(currentViews);
    }
  }

  addActivity('settings.updated', 'site-settings', `Updated site settings (${pageTitle})`);
  await persistSiteData();
  dispatchWebhookEvent('settings.updated', { settings: siteData.settings, views: currentViews });
  res.json({ settings: siteData.settings, views: currentViews });
});

// Internal Tools & Webhook Integrations
app.put('/api/admin/integrations', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rawUrl = sanitizeText(req.body?.webhookUrl, 500);
  const eventsRaw = Array.isArray(req.body?.webhookEvents) ? req.body.webhookEvents : [];
  const allowedEvents = new Set(['content.updated', 'user.changed', 'settings.updated']);
  const cleanEvents = eventsRaw.filter((e) => allowedEvents.has(e));

  if (rawUrl) {
    const check = await validateOutboundWebhookUrl(rawUrl);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }
    siteData.integrations.webhookUrl = check.url;
  } else {
    siteData.integrations.webhookUrl = '';
  }

  siteData.integrations.webhookEvents = cleanEvents.length ? cleanEvents : ['content.updated'];
  addActivity('integrations.updated', 'webhook', rawUrl ? 'Updated outbound webhook configuration' : 'Cleared custom webhook URL');
  await persistSiteData();
  res.json({
    integrations: {
      webhookUrl: getEnvWebhookUrl() ? '' : siteData.integrations.webhookUrl,
      webhookEvents: siteData.integrations.webhookEvents,
      lastWebhookStatus: siteData.integrations.lastWebhookStatus,
      envWebhookConfigured: Boolean(getEnvWebhookUrl())
    }
  });
});

app.post('/api/admin/webhooks/test', requireAdminAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const envUrl = getEnvWebhookUrl();
  const candidateUrl = envUrl || sanitizeText(req.body?.webhookUrl, 500) || siteData.integrations.webhookUrl;
  if (!candidateUrl) {
    return res.status(400).json({ error: 'Provide a webhook URL or set ADMIN_WEBHOOK_URL in .env first.' });
  }
  const check = await validateOutboundWebhookUrl(candidateUrl);
  if (!check.ok) {
    return res.status(400).json({ error: check.error });
  }
  if (!envUrl && req.body?.webhookUrl) {
    siteData.integrations.webhookUrl = check.url;
    await persistSiteData();
  }
  const statusRecord = await dispatchWebhookEvent('webhook.test', {
    message: 'Test ping from 7edhee Admin Console',
    views: currentViews
  });
  res.json({ status: statusRecord });
});

app.get('/api/admin/export', requireAdminAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    exportedAt: new Date().toISOString(),
    views: currentViews,
    profile: siteData.profile,
    about: siteData.about,
    languages: siteData.languages,
    copy: siteData.copy,
    socials: siteData.socials,
    projects: siteData.projects,
    tracks: siteData.tracks,
    users: siteData.users,
    settings: siteData.settings
  });
});

app.get('/api/admin/openapi.json', requireAdminAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.json({
    openapi: '3.0.3',
    info: {
      title: '7edhee Profile & Admin API',
      version: '1.0.0',
      description: 'REST endpoints for Retool, Appsmith, Budibase, n8n, or custom internal tools.'
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer'
        }
      }
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/api/site': { get: { summary: 'Public profile & content payload', security: [] } },
      '/api/views': {
        get: { summary: 'Get current profile views', security: [] },
        post: { summary: 'Increment profile views', security: [] }
      },
      '/api/admin/overview': { get: { summary: 'Fetch full admin dashboard state' } },
      '/api/admin/profile': { put: { summary: 'Update profile, bio blocks, and all website copy' } },
      '/api/admin/languages': { post: { summary: 'Add a programming language or stack item' } },
      '/api/admin/languages/{id}': {
        put: { summary: 'Update a programming language or stack item' },
        delete: { summary: 'Delete a programming language or stack item' }
      },
      '/api/admin/projects': { post: { summary: 'Create a project' } },
      '/api/admin/projects/{id}': {
        put: { summary: 'Update a project' },
        delete: { summary: 'Delete a project' }
      },
      '/api/admin/socials': { post: { summary: 'Create a social link' } },
      '/api/admin/socials/{id}': {
        put: { summary: 'Update a social link' },
        delete: { summary: 'Delete a social link' }
      },
      '/api/admin/tracks': { post: { summary: 'Create a music track' } },
      '/api/admin/tracks/{id}': {
        put: { summary: 'Update a music track' },
        delete: { summary: 'Delete a music track' }
      },
      '/api/admin/users': { post: { summary: 'Create a directory user' } },
      '/api/admin/users/{id}': {
        put: { summary: 'Update a directory user' },
        delete: { summary: 'Delete a directory user' }
      },
      '/api/admin/settings': { put: { summary: 'Update site settings and views' } },
      '/api/admin/export': { get: { summary: 'Export full JSON snapshot' } }
    }
  });
});

// Serve Admin Console only at the configured ADMIN_ROUTE_SLUG (default /7e)
app.get([ADMIN_ROUTE_PATH, `${ADMIN_ROUTE_PATH}/*`], (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'admin.html'));
});

// Optimized Static Asset Caching
app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    maxAge: '1d',
    etag: true,
    lastModified: true
  })
);

app.use(
  '/css',
  express.static(path.join(__dirname, 'css'), {
    maxAge: '1h',
    etag: true,
    lastModified: true
  })
);

app.use(
  express.static(__dirname, {
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  })
);

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

export default app;
