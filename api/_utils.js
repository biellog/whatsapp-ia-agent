const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;

const bucket = globalThis.__waIaRateBucket || new Map();
globalThis.__waIaRateBucket = bucket;

export function json(res, statusCode, payload) {
  res.status(statusCode);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function handleCors(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.end();
    return true;
  }
  return false;
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function rateLimit(req, res, { windowMs = RATE_WINDOW_MS, max = RATE_MAX_REQUESTS } = {}) {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = bucket.get(ip) || { count: 0, resetAt: now + windowMs };

  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }

  entry.count += 1;
  bucket.set(ip, entry);

  // limpeza oportunista
  if (bucket.size > 5000) {
    for (const [key, value] of bucket.entries()) {
      if (now > value.resetAt + windowMs) bucket.delete(key);
    }
  }

  const remaining = Math.max(0, max - entry.count);
  res.setHeader('X-RateLimit-Limit', String(max));
  res.setHeader('X-RateLimit-Remaining', String(remaining));

  if (entry.count > max) {
    json(res, 429, {
      ok: false,
      error: 'Limite de requisições atingido. Aguarde um pouco e tente novamente.',
    });
    return false;
  }

  return true;
}

export function getEnv(name, fallback = '') {
  const value = process.env[name];
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}
