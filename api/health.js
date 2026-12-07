import { handleCors, json } from './_utils.js';

export default function handler(req, res) {
  if (handleCors(req, res)) return;

  json(res, 200, {
    ok: true,
    name: 'whatsapp-ia-agent',
    mode: 'vercel-serverless',
    now: new Date().toISOString(),
    note: 'Painel/API no ar. O bot WhatsApp contínuo (WhatsApp Web) deve rodar em um processo Node separado (PC/VPS).',
  });
}
