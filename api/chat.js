import { handleCors, json, rateLimit, getEnv } from './_utils.js';

const DEFAULT_SYSTEM_PROMPT = `Você é um assistente virtual atencioso e objetivo que responde mensagens no WhatsApp.

Diretrizes:
- Responda em português do Brasil, de forma clara e natural.
- Seja útil, educado e direto ao ponto.
- Se não souber algo, seja honesto e diga que não sabe.
- Não invente informações, preços, prazos ou políticas.
- Quando a pergunta for ambígua, faça uma pergunta curta para esclarecer.
- Use formatação simples e evite respostas longas demais.`;

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function sanitizeMessages(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m) => ({
      role: m.role,
      content: String(m.content).trim().slice(0, 2000),
    }))
    .filter((m) => m.content);
}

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
    const history = sanitizeMessages(body?.history);

    if (!message) {
      json(res, 400, { ok: false, error: 'Mensagem vazia.' });
      return;
    }

    const apiKey = getEnv('OPENAI_API_KEY', '');
    const baseURL = getEnv('OPENAI_BASE_URL', 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');
    const botName = getEnv('BOT_NAME', 'Assistente');
    const systemPrompt = getEnv('SYSTEM_PROMPT', DEFAULT_SYSTEM_PROMPT);
    const timeoutMs = clamp(Number(getEnv('AI_TIMEOUT_MS', '20000')) || 20000, 3000, 25000);
    const maxTokens = clamp(Number(getEnv('AI_MAX_TOKENS', '500')) || 500, 1, 800);

    if (!apiKey) {
      json(res, 500, {
        ok: false,
        error: 'OPENAI_API_KEY não configurada no servidor (Vercel). Configure nas Environment Variables.',
      });
      return;
    }

    const messages = [
      {
        role: 'system',
        content: `${systemPrompt}\n\nNome do assistente: ${botName}\nCanal: app mobile/painel web.\nResponda apenas com a mensagem final.`,
      },
      ...history,
      { role: 'user', content: message },
    ];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      response = await fetch(`${baseURL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
          max_tokens: maxTokens,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiMessage = data?.error?.message || data?.message || `Erro ${response.status}`;
      json(res, response.status, {
        ok: false,
        error: `Erro da API de IA (${response.status}): ${apiMessage}`,
      });
      return;
    }

    const reply = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!reply) {
      json(res, 502, { ok: false, error: 'A IA retornou resposta vazia.' });
      return;
    }

    json(res, 200, {
      ok: true,
      reply,
      model,
      usage: data?.usage || null,
    });
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    json(res, isAbort ? 504 : 500, {
      ok: false,
      error: isAbort ? 'Tempo esgotado ao chamar a IA.' : (err?.message || 'Erro interno.'),
    });
  }
}
