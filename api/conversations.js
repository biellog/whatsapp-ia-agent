import { handleCors, json } from './_utils.js';

export default function handler(req, res) {
  if (handleCors(req, res)) return;

  // No deploy serverless (Vercel) não há histórico persistente do bot local.
  // O chat do painel funciona por /api/chat; esta rota existe para compatibilidade.
  json(res, 200, {
    ok: true,
    conversations: [],
    stats: { chats: 0, messages: 0 },
    note: 'Histórico persistente não disponível no modo serverless.',
  });
}
