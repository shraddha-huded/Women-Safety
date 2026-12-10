import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 32768) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw Object.assign(new Error('Request body too large'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 });
  }
}

export function createAppServer(options = {}) {
  const publicDir = path.resolve(options.publicDir || DEFAULT_PUBLIC_DIR);
  const webhookUrl = options.webhookUrl ?? process.env.ALERT_WEBHOOK_URL ?? '';
  const webhookToken = options.webhookToken ?? process.env.ALERT_WEBHOOK_TOKEN ?? '';
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, webhookConfigured: Boolean(webhookUrl) });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/capabilities') {
      sendJson(res, 200, { webhookConfigured: Boolean(webhookUrl) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sos-relay') {
      if (!webhookUrl) {
        sendJson(res, 503, {
          delivered: false,
          error: 'No ALERT_WEBHOOK_URL is configured on this server.'
        });
        return;
      }

      try {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.recipients) || body.recipients.length === 0 || typeof body.message !== 'string') {
          sendJson(res, 400, {
            delivered: false,
            error: 'Relay request requires non-empty recipients and message.'
          });
          return;
        }

        const headers = { 'Content-Type': 'application/json' };
        if (webhookToken) {
          headers.Authorization = `Bearer ${webhookToken}`;
        }

        const upstream = await fetchImpl(webhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(body)
        });

        if (!upstream.ok) {
          sendJson(res, 502, {
            delivered: false,
            error: `Upstream relay returned HTTP ${upstream.status}.`
          });
          return;
        }

        sendJson(res, 200, { delivered: true });
      } catch (err) {
        const status = err?.statusCode || 502;
        sendJson(res, status, {
          delivered: false,
          error: err?.message || 'Unable to forward SOS relay payload.'
        });
      }
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const candidatePath = path.resolve(publicDir, relativePath);

    if (!candidatePath.startsWith(publicDir + path.sep) && candidatePath !== publicDir) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    try {
      const stat = await fs.stat(candidatePath);
      const targetFile = stat.isDirectory() ? path.join(candidatePath, 'index.html') : candidatePath;
      const content = await fs.readFile(targetFile);
      const ext = path.extname(targetFile).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createAppServer();
  server.listen(port, host, () => {
    console.log(`Haven server running at http://${host}:${port}`);
  });
}
