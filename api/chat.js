import { handleCors, json, rateLimit } from './_utils.js';
import { generateAIReply } from './_ai.js';

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return;

  if (req.method !== 'POST') {
    json(res, 405, { ok: false, error: 'Método não permitido. Use POST.' });
    return;
  }

  if (!rateLimit(req, res, { windowMs: 60_000, max: 15 })) return;

  try {
    const body = await readBody(req);
    const message = String(body?.message || '').trim().slice(0, 2000);
    const userName = String(body?.userName || 'Usuário').trim().slice(0, 80);
    const history = Array.isArray(body?.history) ? body.history : [];

    if (!message) {
      json(res, 400, { ok: false, error: 'Mensagem vazia.' });
      return;
    }

    const result = await generateAIReply({
      userMessage: message,
      history,
      userName,
      channel: 'app mobile/painel web',
    });

    json(res, 200, {
      ok: true,
      reply: result.reply,
      model: result.model,
      usage: result.usage,
    });
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    const status = isAbort ? 504 : (Number(err?.statusCode) || 500);
    json(res, status, {
      ok: false,
      error: isAbort ? 'Tempo esgotado ao chamar a IA.' : (err?.message || 'Erro interno.'),
    });
  }
}
