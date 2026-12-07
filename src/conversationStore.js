import fs from 'node:fs';
import path from 'node:path';
import { logger } from './logger.js';

export class ConversationStore {
  constructor({ maxMessages = 20, filePath = '' } = {}) {
    this.maxMessages = Math.max(2, Number(maxMessages) || 20);
    this.filePath = typeof filePath === 'string' ? filePath.trim() : '';
    this.chats = new Map();
    this._saveTimer = null;
    this._dirty = false;
    this._load();
  }

  _load() {
    if (!this.filePath) return;

    try {
      if (!fs.existsSync(this.filePath)) return;

      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const data = JSON.parse(raw);
      const chats = data?.chats;

      if (!chats || typeof chats !== 'object') return;

      for (const [chatId, value] of Object.entries(chats)) {
        if (!chatId || !value || !Array.isArray(value.messages)) continue;

        const messages = value.messages
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim()
          )
          .map((m) => ({
            role: m.role,
            content: String(m.content),
            ts: Number(m.ts) || Date.now(),
          }));

        if (messages.length === 0) continue;

        this.chats.set(chatId, {
          messages: messages.slice(-this.maxMessages),
          updatedAt: Number(value.updatedAt) || Date.now(),
        });
      }

      logger.info(`Histórico carregado: ${this.chats.size} conversa(s).`, {
        file: this.filePath,
      });
    } catch (err) {
      logger.warn('Não foi possível carregar o histórico. Começando vazio.', err);
    }
  }

  _scheduleSave() {
    if (!this.filePath) return;
    this._dirty = true;
    if (this._saveTimer) return;

    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this._flush();
    }, 1500);

    if (typeof this._saveTimer.unref === 'function') {
      this._saveTimer.unref();
    }
  }

  _flush() {
    if (!this.filePath || !this._dirty) return;

    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });

      const payload = {
        version: 1,
        savedAt: new Date().toISOString(),
        chats: Object.fromEntries(this.chats.entries()),
      };

      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
      this._dirty = false;
    } catch (err) {
      logger.error('Falha ao salvar histórico.', err);
    }
  }

  getMessages(chatId) {
    const entry = this.chats.get(String(chatId));
    if (!entry) return [];
    return entry.messages.map((m) => ({ role: m.role, content: m.content }));
  }

  append(chatId, role, content) {
    const key = String(chatId);
    const text = String(content ?? '').trim();
    if (!key || !text) return;
    if (role !== 'user' && role !== 'assistant') return;

    const entry = this.chats.get(key) || { messages: [], updatedAt: 0 };
    entry.messages.push({ role, content: text, ts: Date.now() });

    if (entry.messages.length > this.maxMessages) {
      entry.messages = entry.messages.slice(-this.maxMessages);
    }

    entry.updatedAt = Date.now();
    this.chats.set(key, entry);
    this._scheduleSave();
  }

  clear(chatId) {
    const key = String(chatId);
    const existed = this.chats.delete(key);
    if (existed) {
      this._dirty = true;
      this._flush();
    }
    return existed;
  }

  clearAll() {
    this.chats.clear();
    this._dirty = true;
    this._flush();
  }

  stats() {
    let messages = 0;
    for (const value of this.chats.values()) {
      messages += Array.isArray(value.messages) ? value.messages.length : 0;
    }
    return { chats: this.chats.size, messages };
  }

  close() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this._flush();
  }
}
