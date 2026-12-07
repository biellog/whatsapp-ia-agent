import { getEnv } from './_utils.js';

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

export function sanitizeHistory(input) {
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

export async function generateAIReply({
  userMessage,
  history = [],
  userName = 'Usuário',
  channel = 'WhatsApp',
  systemPrompt,
} = {}) {
  const message = String(userMessage || '').trim().slice(0, 2000);
  if (!message) throw new Error('Mensagem vazia.');

  const apiKey = getEnv('OPENAI_API_KEY', '');
  const baseURL = getEnv('OPENAI_BASE_URL', 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');
  const botName = getEnv('BOT_NAME', 'Assistente');
  const prompt = String(systemPrompt || getEnv('SYSTEM_PROMPT', DEFAULT_SYSTEM_PROMPT)).trim() || DEFAULT_SYSTEM_PROMPT;
  const timeoutMs = clamp(Number(getEnv('AI_TIMEOUT_MS', '20000')) || 20000, 3000, 25000);
  const maxTokens = clamp(Number(getEnv('AI_MAX_TOKENS', '500')) || 500, 1, 800);

  if (!apiKey) {
    const err = new Error('OPENAI_API_KEY não configurada no servidor (Vercel). Configure nas Environment Variables.');
    err.statusCode = 500;
    throw err;
  }

  const messages = [
    {
      role: 'system',
      content: `${prompt}\n\nNome do assistente: ${botName}\nCanal: ${channel}.\nResponda apenas com a mensagem final.`,
    },
    ...sanitizeHistory(history),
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
        Authorization: `Bearer ${apiKey}`,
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
    const err = new Error(`Erro da API de IA (${response.status}): ${apiMessage}`);
    err.statusCode = response.status;
    throw err;
  }

  const reply = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!reply) {
    const err = new Error('A IA retornou resposta vazia.');
    err.statusCode = 502;
    throw err;
  }

  return { reply, model, usage: data?.usage || null };
}
