export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeNumber(value) {
  // Mantém apenas dígitos. Ex: "5511999999999@c.us" -> "5511999999999"
  return String(value || '').replace(/\D/g, '');
}

export function isGroupChat(chatId) {
  return String(chatId || '').endsWith('@g.us');
}

export function isNewsletter(chatId) {
  return String(chatId || '').endsWith('@newsletter');
}

export function isBroadcast(chatId) {
  const id = String(chatId || '');
  return id === 'status@broadcast' || id.endsWith('@broadcast');
}

export function truncate(text, max = 4000) {
  const s = String(text || '');
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 20)).trimEnd()}\n\n[...mensagem cortada]`;
}

export function safeText(text) {
  return String(text ?? '').replace(/\u0000/g, '').trim();
}

export function nowMs() {
  return Date.now();
}

export function previewText(text, max = 120) {
  const clean = safeText(text).replace(/\s+/g, ' ');
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 3)}...`;
}
