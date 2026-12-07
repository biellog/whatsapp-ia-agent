import 'dotenv/config';

function env(name, fallback = '') {
  const value = process.env[name];
  if (value === undefined || value === null) return fallback;
  return value;
}

function envString(name, fallback = '') {
  const value = process.env[name];
  if (value === undefined || value === null || value === '') return fallback;
  return value;
}

function envBool(name, fallback = false) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'sim', 'y', 'on'].includes(String(raw).toLowerCase().trim());
}

function envInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(String(raw), 10);
  return Number.isFinite(n) ? n : fallback;
}

function envFloat(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseFloat(String(raw));
  return Number.isFinite(n) ? n : fallback;
}

function envList(name) {
  const raw = envString(name, '');
  if (!raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function envHistoryFile(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === null) return fallback;
  const trimmed = String(raw).trim();
  if (trimmed === '') return fallback;
  if (['none', 'off', 'false', '0', 'disabled'].includes(trimmed.toLowerCase())) return '';
  return trimmed;
}

const DEFAULT_SYSTEM_PROMPT = `Você é um assistente virtual atencioso e objetivo que responde mensagens no WhatsApp.

Diretrizes:
- Responda em português do Brasil, de forma clara e natural.
- Seja útil, educado e direto ao ponto.
- Se não souber algo, seja honesto e diga que não sabe.
- Não invente informações, preços, prazos ou políticas.
- Quando a pergunta for ambígua, faça uma pergunta curta para esclarecer.
- Use formatação simples (texto curto, listas quando ajudar). Evite respostas longas demais para WhatsApp.
- Se o usuário pedir algo inseguro, ilegal ou inadequado, recuse com respeito e ofereça uma alternativa segura.`;

export const config = {
  openai: {
    apiKey: envString('OPENAI_API_KEY', ''),
    baseURL: envString('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
    model: envString('OPENAI_MODEL', 'gpt-4o-mini'),
    timeoutMs: envInt('AI_TIMEOUT_MS', 30000),
    maxTokens: Math.max(1, envInt('AI_MAX_TOKENS', 700)),
    temperature: Math.min(2, Math.max(0, envFloat('AI_TEMPERATURE', 0.7))),
  },
  bot: {
    name: envString('BOT_NAME', 'Assistente'),
    systemPrompt: envString('SYSTEM_PROMPT', DEFAULT_SYSTEM_PROMPT),
    maxHistoryMessages: Math.max(2, envInt('MAX_HISTORY_MESSAGES', 20)),
  },
  filters: {
    allowedNumbers: envList('ALLOWED_NUMBERS'),
    blockedNumbers: envList('BLOCKED_NUMBERS'),
    respondGroups: envBool('RESPOND_GROUPS', false),
    triggerPrefix: envString('TRIGGER_PREFIX', '').trim(),
    respondToSelf: envBool('RESPOND_TO_SELF', false),
  },
  limits: {
    cooldownMs: Math.max(0, envInt('COOLDOWN_MS', 3000)),
    ignoreMessagesOlderThanMs: Math.max(0, envInt('IGNORE_MESSAGES_OLDER_THAN_MS', 60000)),
  },
  session: {
    name: envString('SESSION_NAME', 'whatsapp-ia-agent'),
    historyFile: envHistoryFile('HISTORY_FILE', './data/history.json'),
  },
  browser: {
    executablePath: envString('PUPPETEER_EXECUTABLE_PATH', ''),
    headless: envBool('PUPPETEER_HEADLESS', true),
  },
  server: {
    port: envInt('PORT', 3000),
    host: envString('HOST', '0.0.0.0'),
  },
  whatsapp: {
    webVersionCacheUrl: envString(
      'WA_WEB_VERSION_CACHE_URL',
      'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.3000.1057625226-alpha.html'
    ),
    authTimeoutMs: Math.max(0, envInt('WA_AUTH_TIMEOUT_MS', 120000)),
    qrMaxRetries: Math.max(0, envInt('WA_QR_MAX_RETRIES', 5)),
    pairingNumber: envString('WA_PAIRING_NUMBER', '').replace(/\D/g, ''),
  },
  logLevel: envString('LOG_LEVEL', 'info'),
};

export function validateConfig() {
  const errors = [];

  if (!config.openai.apiKey) {
    errors.push(
      'OPENAI_API_KEY não definida. Defina a chave no arquivo .env (para provedores locais como LM Studio/Ollama, use qualquer valor, ex: "local").'
    );
  }

  if (!config.openai.baseURL) {
    errors.push('OPENAI_BASE_URL está vazia.');
  }

  if (!config.openai.model) {
    errors.push('OPENAI_MODEL está vazio.');
  }

  if (config.filters.respondToSelf && !config.filters.triggerPrefix) {
    // Not a fatal error, but dangerous. We warn loudly at runtime; keep as warning.
  }

  return errors;
}

export function getConfigWarnings() {
  const warnings = [];

  if (config.filters.respondToSelf && !config.filters.triggerPrefix) {
    warnings.push(
      'RESPOND_TO_SELF=true sem TRIGGER_PREFIX: risco de loop. Recomendo definir TRIGGER_PREFIX (ex: !ia).'
    );
  }

  if (config.filters.respondGroups && !config.filters.triggerPrefix) {
    warnings.push(
      'RESPOND_GROUPS=true sem TRIGGER_PREFIX: o bot responderá TODAS as mensagens do grupo. Considere definir TRIGGER_PREFIX (ex: !ia).'
    );
  }

  if (config.filters.allowedNumbers.length === 0 && config.filters.respondGroups) {
    warnings.push(
      'Bot respondendo grupos sem ALLOWED_NUMBERS: qualquer pessoa no grupo poderá acionar a IA.'
    );
  }

  return warnings;
}
