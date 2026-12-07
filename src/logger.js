import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function currentLevel() {
  const raw = (config?.logLevel || process.env.LOG_LEVEL || 'info').toLowerCase().trim();
  return LEVELS[raw] ?? LEVELS.info;
}

function ts() {
  return new Date().toISOString();
}

function serialize(meta) {
  if (meta === undefined) return '';
  if (meta instanceof Error) {
    return `\n${meta.stack || meta.message}`;
  }
  if (typeof meta === 'string') return ` ${meta}`;
  if (typeof meta === 'number' || typeof meta === 'boolean') return ` ${String(meta)}`;
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return ` ${String(meta)}`;
  }
}

function write(level, msg, meta) {
  if (LEVELS[level] < currentLevel()) return;
  const line = `[${ts()}] [${level.toUpperCase()}] ${msg}${serialize(meta)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg, meta) => write('debug', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
};
