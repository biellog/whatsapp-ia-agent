import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { logger } from './logger.js';
import { generateReply, getAIInfo } from './ai.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, statusCode, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(text),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

async function readBody(req, limitBytes = 1024 * 1024) {
  return await new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Payload muito grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf-8'));
    });

    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('JSON inválido no corpo da requisição.');
  }
}

function safePathname(urlPath) {
  try {
    const decoded = decodeURIComponent(urlPath);
    return decoded;
  } catch {
    return urlPath;
  }
}

function serveStatic(req, res, pathname) {
  let relative = pathname === '/' ? '/index.html' : pathname;
  relative = safePathname(relative);

  // Prevent path traversal
  const normalized = path.normalize(relative).replace(/^([.][.][/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, normalized);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, 'Forbidden');
    return;
  }

  let finalPath = filePath;
  try {
    const stat = fs.existsSync(finalPath) ? fs.statSync(finalPath) : null;
    if (stat && stat.isDirectory()) {
      finalPath = path.join(finalPath, 'index.html');
    }
  } catch {
    // ignore
  }

  if (!fs.existsSync(finalPath) || !fs.statSync(finalPath).isFile()) {
    // SPA fallback
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      const html = fs.readFileSync(indexPath);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': html.length,
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    }
    sendText(res, 404, 'Not found');
    return;
  }

  const ext = path.extname(finalPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(finalPath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
  });
  res.end(data);
}

function getPublicConfig() {
  return {
    botName: config.bot.name,
    model: config.openai.model,
    baseURL: config.openai.baseURL,
    hasApiKey: Boolean(config.openai.apiKey),
    respondGroups: config.filters.respondGroups,
    triggerPrefix: config.filters.triggerPrefix || '',
    pairingNumber: config.whatsapp.pairingNumber || '',
    serverPort: config.server.port,
  };
}

function listConversations(store) {
  const chats = [];
  for (const [chatId, value] of store.chats.entries()) {
    const messages = Array.isArray(value?.messages) ? value.messages : [];
    const last = messages[messages.length - 1] || null;
    chats.push({
      chatId,
      messageCount: messages.length,
      updatedAt: value?.updatedAt || null,
      lastMessage: last
        ? {
            role: last.role,
            content: String(last.content || '').slice(0, 200),
            ts: last.ts || null,
          }
        : null,
    });
  }

  chats.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  return chats;
}

export function createServer({ agent }) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;
      const method = (req.method || 'GET').toUpperCase();

      // CORS preflight
      if (method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
        });
        res.end();
        return;
      }

      // --- API ---
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          name: 'whatsapp-ia-agent',
          now: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        const state = agent.getState();
        sendJson(res, 200, {
          ok: true,
          state,
          ai: getAIInfo(),
          config: getPublicConfig(),
          conversations: agent.store.stats(),
        });
        return;
      }

      if (pathname === '/api/config' && method === 'GET') {
        sendJson(res, 200, { ok: true, config: getPublicConfig() });
        return;
      }

      if (pathname === '/api/conversations' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          conversations: listConversations(agent.store),
          stats: agent.store.stats(),
        });
        return;
      }

      const convoMatch = pathname.match(/^\/api\/conversations\/([^/]+)(?:\/messages)?$/);
      if (convoMatch && method === 'GET') {
        const chatId = decodeURIComponent(convoMatch[1]);
        const messages = agent.store.getMessages(chatId);
        sendJson(res, 200, { ok: true, chatId, messages });
        return;
      }

      const clearMatch = pathname.match(/^\/api\/conversations\/([^/]+)\/clear$/);
      if (clearMatch && method === 'POST') {
        const chatId = decodeURIComponent(clearMatch[1]);
        agent.store.clear(chatId);
        sendJson(res, 200, { ok: true, chatId, cleared: true });
        return;
      }

      if (pathname === '/api/chat' && method === 'POST') {
        const body = await readJsonBody(req);
        const message = String(body?.message || '').trim();
        const chatId = String(body?.chatId || 'painel-teste').trim() || 'painel-teste';
        const userName = String(body?.userName || 'Usuário do painel').trim();

        if (!message) {
          sendJson(res, 400, { ok: false, error: 'Mensagem vazia.' });
          return;
        }

        const history = agent.store.getMessages(chatId);
        const reply = await generateReply({ chatId, userName, userMessage: message, history });

        agent.store.append(chatId, 'user', message);
        agent.store.append(chatId, 'assistant', reply);

        sendJson(res, 200, {
          ok: true,
          chatId,
          reply,
          history: agent.store.getMessages(chatId),
        });
        return;
      }

      if (pathname === '/api/pairing-code' && method === 'GET') {
        const state = agent.getState();
        sendJson(res, 200, {
          ok: true,
          status: state.status,
          pairingCode: state.pairingCode,
          pairingNumber: state.pairingNumber,
          qr: state.qr,
          qrUpdatedAt: state.qrUpdatedAt,
        });
        return;
      }

      if (pathname === '/api/whatsapp/request-pairing' && method === 'POST') {
        if (typeof agent.requestPairingCodeNow !== 'function') {
          sendJson(res, 501, { ok: false, error: 'Este servidor nǜo suporta pareamento sob demanda.' });
          return;
        }

        const body = await readJsonBody(req);
        const number = String(body?.number || '').trim();
        if (!number) {
          sendJson(res, 400, { ok: false, error: 'Informe o nǧmero com DDI e DDD (ex.: 5511999999999).' });
          return;
        }

        try {
          const result = await agent.requestPairingCodeNow(number);
          sendJson(res, 200, {
            ok: true,
            message: 'C��digo de pareamento gerado. Digite no WhatsApp do celular.',
            pairingCode: result.code,
            pairingNumber: result.number,
            state: agent.getState(),
          });
        } catch (err) {
          sendJson(res, 400, {
            ok: false,
            error: err?.message || 'Falha ao gerar c��digo de pareamento.',
            state: agent.getState(),
          });
        }
        return;
      }

      if (pathname === '/api/clear-session' && method === 'POST') {
        // Only clears local auth session files (user must stop bot first ideally)
        const authDir = path.resolve(process.cwd(), '.wwebjs_auth');
        const cacheDir = path.resolve(process.cwd(), '.wwebjs_cache');
        const result = { ok: true, removed: [], errors: [] };
        for (const dir of [authDir, cacheDir]) {
          try {
            if (fs.existsSync(dir)) {
              fs.rmSync(dir, { recursive: true, force: true });
              result.removed.push(dir);
            }
          } catch (err) {
            result.errors.push({ dir, error: err?.message || String(err) });
          }
        }
        result.note = 'Sessão limpa. Reinicie o bot para gerar um novo QR/código de pareamento.';
        sendJson(res, 200, result);
        return;
      }

      // --- Static files / app ---
      if (method === 'GET') {
        serveStatic(req, res, pathname);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Rota não encontrada.' });
    } catch (err) {
      logger.error('Erro no servidor HTTP.', err);
      sendJson(res, 500, {
        ok: false,
        error: err?.message || 'Erro interno no servidor.',
      });
    }
  });

  return {
    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.server.port, config.server.host, () => {
          server.off('error', reject);
          const address = server.address();
          const port = typeof address === 'object' && address ? address.port : config.server.port;
          logger.info(`Painel web disponível em http://localhost:${port}`);
          resolve({ port });
        });
      });
    },
    stop() {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
    server,
  };
}
