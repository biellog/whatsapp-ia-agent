import { json, getEnv, rateLimit } from './_utils.js';
import { generateAIReply } from './_ai.js';

const DEFAULT_SYSTEM_PROMPT = `Você é um assistente virtual atencioso e objetivo que responde mensagens no WhatsApp.

Diretrizes:
- Responda em português do Brasil, de forma clara e natural.
- Seja útil, educado e direto ao ponto.
- Se não souber algo, seja honesto e diga que não sabe.
- Não invente informações, preços, prazos ou políticas.
- Quando a pergunta for ambígua, faça uma pergunta curta para esclarecer.
- Use formatação simples e evite respostas longas demais.`;

const processedIds = globalThis.__waCloudProcessedIds || new Map();
globalThis.__waCloudProcessedIds = processedIds;

function markProcessed(id) {
  if (!id) return false;
  const now = Date.now();
  const ttl = 10 * 60 * 1000;
  const seenAt = processedIds.get(id);
  if (seenAt && now - seenAt < ttl) return true;
  processedIds.set(id, now);
  if (processedIds.size > 5000) {
    for (const [k, v] of processedIds.entries()) {
      if (now - v > ttl) processedIds.delete(k);
    }
  }
  return false;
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

function getQuery(req) {
  return req.query && typeof req.query === 'object' ? req.query : {};
}

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function pickTextMessage(msg) {
  if (!msg) return '';
  if (msg.type === 'text') return String(msg.text?.body || '').trim();
  if (msg.type === 'interactive') {
    return String(
      msg.interactive?.button_reply?.title ||
      msg.interactive?.list_reply?.title ||
      msg.interactive?.button_reply?.id ||
      msg.interactive?.list_reply?.id ||
      ''
    ).trim();
  }
  if (msg.type === 'button') return String(msg.button?.text || msg.button?.payload || '').trim();
  return '';
}

async function sendWhatsAppText({ to, text }) {
  const token = getEnv('WHATSAPP_TOKEN', '') || getEnv('WHATSAPP_ACCESS_TOKEN', '');
  const phoneNumberId = getEnv('WHATSAPP_PHONE_NUMBER_ID', '');
  const version = getEnv('WHATSAPP_CLOUD_API_VERSION', 'v20.0');

  if (!token) throw new Error('WHATSAPP_TOKEN não configurado.');
  if (!phoneNumberId) throw new Error('WHATSAPP_PHONE_NUMBER_ID não configurado.');

  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: String(text).slice(0, 4096) },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.error?.message || `Erro ${response.status}`;
    const err = new Error(`Falha ao enviar mensagem no WhatsApp Cloud API: ${msg}`);
    err.statusCode = response.status;
    throw err;
  }
  return data;
}

function shouldIgnoreByPolicy({ from, text }) {
  const blocked = getEnv('BLOCKED_NUMBERS', '')
    .split(',')
    .map(normalizePhone)
    .filter(Boolean);
  const allowed = getEnv('ALLOWED_NUMBERS', '')
    .split(',')
    .map(normalizePhone)
    .filter(Boolean);

  const fromNorm = normalizePhone(from);
  if (blocked.length && blocked.includes(fromNorm)) return 'blocked';

  if (allowed.length) {
    const ok = allowed.some((n) => fromNorm === n || fromNorm.endsWith(n) || n.endsWith(fromNorm));
    if (!ok) return 'not-allowed';
  }

  const prefix = getEnv('TRIGGER_PREFIX', '').trim();
  if (prefix && !String(text || '').startsWith(prefix)) return 'prefix-missing';

  return null;
}

function stripTriggerPrefix(text) {
  const prefix = getEnv('TRIGGER_PREFIX', '').trim();
  if (!prefix) return String(text || '').trim();
  const raw = String(text || '');
  if (!raw.startsWith(prefix)) return raw.trim();
  return raw.slice(prefix.length).trim();
}

export default async function handler(req, res) {
  // Verificação do webhook (Meta)
  if (req.method === 'GET') {
    const q = getQuery(req);
    const mode = q['hub.mode'];
    const token = q['hub.verify_token'];
    const challenge = q['hub.challenge'];
    const verifyToken = getEnv('WHATSAPP_VERIFY_TOKEN', '');

    if (mode === 'subscribe' && verifyToken && token === verifyToken) {
      res.status(200).setHeader('Content-Type', 'text/plain; charset=utf-8').send(String(challenge ?? ''));
      return;
    }

    res.status(403).setHeader('Content-Type', 'text/plain; charset=utf-8').send('Forbidden');
    return;
  }

  if (req.method !== 'POST') {
    json(res, 405, { ok: false, error: 'Método não permitido.' });
    return;
  }

  // Rate limit best-effort por IP do webhook
  if (!rateLimit(req, res, { windowMs: 60_000, max: 120 })) return;

  const body = await readBody(req);

  // Sempre responder 200 ao Meta rapidamente em caso de formato inesperado
  try {
    const entries = Array.isArray(body?.entry) ? body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        const messages = Array.isArray(value?.messages) ? value.messages : [];
        const contacts = Array.isArray(value?.contacts) ? value.contacts : [];
        const contactName = String(contacts?.[0]?.profile?.name || 'Usuário').trim().slice(0, 80) || 'Usuário';

        for (const msg of messages) {
          const msgId = String(msg?.id || '').trim();
          if (markProcessed(msgId)) continue;

          const from = String(msg?.from || '').trim();
          if (!from) continue;

          const text = pickTextMessage(msg);
          if (!text) {
            // Mensagem não-texto: responde orientação curta
            if (msg?.type && msg.type !== 'reaction') {
              try {
                await sendWhatsAppText({ to: from, text: 'Por enquanto consigo responder mensagens de texto. Pode escrever sua dúvida por aqui? 🙂' });
              } catch (_) {
                // ignora falha de envio para não travar webhook
              }
            }
            continue;
          }

          const policyBlock = shouldIgnoreByPolicy({ from, text });
          if (policyBlock) continue;

          const cleanText = stripTriggerPrefix(text);
          if (!cleanText) continue;

          // Comandos simples
          const lower = cleanText.toLowerCase();
          if (lower === '/ajuda' || lower === '/help') {
            await sendWhatsAppText({
              to: from,
              text: `Comandos disponíveis:\n/ajuda - mostra esta ajuda\n/status - mostra status do bot\n\nEnvie sua mensagem normalmente que eu respondo com IA.`,
            });
            continue;
          }
          if (lower === '/status') {
            const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');
            await sendWhatsAppText({ to: from, text: `🤖 Bot online (WhatsApp Cloud API)\nModelo: ${model}` });
            continue;
          }
          if (lower === '/reset') {
            await sendWhatsAppText({ to: from, text: 'No modo Cloud API (serverless) não há histórico salvo por conversa. Envie sua nova pergunta normalmente.' });
            continue;
          }

          const ai = await generateAIReply({
            userMessage: cleanText,
            history: [], // serverless stateless por padrão
            userName: contactName,
            channel: 'WhatsApp (Cloud API)',
            systemPrompt: getEnv('SYSTEM_PROMPT', DEFAULT_SYSTEM_PROMPT),
          });

          await sendWhatsAppText({ to: from, text: ai.reply });
        }
      }
    }
  } catch (err) {
    // Loga no console da Vercel, mas responde 200 para evitar retry storm do Meta quando possível
    console.error('[whatsapp-webhook] erro:', err?.message || err);
  }

  json(res, 200, { ok: true });
}
