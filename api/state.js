import { handleCors, json, getEnv } from './_utils.js';

export default function handler(req, res) {
  if (handleCors(req, res)) return;

  const hasApiKey = Boolean(getEnv('OPENAI_API_KEY', ''));
  const baseURL = getEnv('OPENAI_BASE_URL', 'https://api.openai.com/v1');
  const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');
  const botName = getEnv('BOT_NAME', 'Assistente');

  json(res, 200, {
    ok: true,
    state: {
      status: 'cloud',
      qr: null,
      pairingCode: null,
      pairingNumber: null,
      me: null,
      stats: {
        receivedMessages: 0,
        repliedMessages: 0,
        ignoredMessages: 0,
        errors: 0,
        lastMessageAt: null,
        lastReplyAt: null,
      },
      note: 'Deploy na Vercel: o painel e a API de chat funcionam aqui. A conexão contínua do WhatsApp Web precisa rodar em um servidor Node (PC/VPS).',
    },
    ai: {
      baseURL,
      model,
      hasApiKey,
    },
    config: {
      botName,
      model,
      baseURL,
      hasApiKey,
      respondGroups: false,
      triggerPrefix: '',
      pairingNumber: '',
      serverPort: null,
      vercel: true,
    },
    conversations: { chats: 0, messages: 0 },
  });
}
