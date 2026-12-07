import { handleCors, json, getEnv } from './_utils.js';

export default function handler(req, res) {
  if (handleCors(req, res)) return;

  const hasApiKey = Boolean(getEnv('OPENAI_API_KEY', ''));
  const baseURL = getEnv('OPENAI_BASE_URL', 'https://api.openai.com/v1');
  const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');
  const botName = getEnv('BOT_NAME', 'Assistente');

  const waToken = Boolean(getEnv('WHATSAPP_TOKEN', '') || getEnv('WHATSAPP_ACCESS_TOKEN', ''));
  const waPhoneId = Boolean(getEnv('WHATSAPP_PHONE_NUMBER_ID', ''));
  const waVerify = Boolean(getEnv('WHATSAPP_VERIFY_TOKEN', ''));
  const cloudApiConfigured = waToken && waPhoneId && waVerify;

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
      note: cloudApiConfigured
        ? 'Modo Vercel ativo: API de chat e webhook da WhatsApp Cloud API configurados. O pareamento por QR não é usado nesse modo.'
        : 'Deploy na Vercel: o painel e a API de chat funcionam aqui. Para responder WhatsApp sem computador, configure a WhatsApp Cloud API (Meta) e o webhook /api/whatsapp-webhook.',
      cloudApiConfigured,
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
      triggerPrefix: getEnv('TRIGGER_PREFIX', ''),
      pairingNumber: '',
      serverPort: null,
      vercel: true,
      cloudApiConfigured,
    },
    conversations: { chats: 0, messages: 0 },
  });
}
