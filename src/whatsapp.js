import fs from 'node:fs';
import path from 'node:path';
import pkg from 'whatsapp-web.js';
import qrcodeTerminal from 'qrcode-terminal';
import { config, getConfigWarnings } from './config.js';
import { logger } from './logger.js';
import { generateReply, getAIInfo } from './ai.js';
import { ConversationStore } from './conversationStore.js';
import {
  isBroadcast,
  isGroupChat,
  isNewsletter,
  normalizeNumber,
  previewText,
  safeText,
  truncate,
} from './utils.js';

const { Client, LocalAuth } = pkg;
const qrcode = qrcodeTerminal?.default || qrcodeTerminal;

function rememberId(set, id, ttlMs = 10 * 60 * 1000) {
  if (!id) return;
  set.add(id);
  const timer = setTimeout(() => set.delete(id), ttlMs);
  if (typeof timer.unref === 'function') timer.unref();
}

function normalizeForCompare(value) {
  return normalizeNumber(value);
}

function isAllowedNumber(contactNumber, allowedNumbers) {
  if (!Array.isArray(allowedNumbers) || allowedNumbers.length === 0) return true;
  const contact = normalizeForCompare(contactNumber);
  if (!contact) return false;

  return allowedNumbers.some((entry) => {
    const allowed = normalizeForCompare(entry);
    if (!allowed) return false;
    return contact === allowed || contact.endsWith(allowed) || allowed.endsWith(contact);
  });
}

function isBlockedNumber(contactNumber, blockedNumbers) {
  if (!Array.isArray(blockedNumbers) || blockedNumbers.length === 0) return false;
  const contact = normalizeForCompare(contactNumber);
  if (!contact) return false;

  return blockedNumbers.some((entry) => {
    const blocked = normalizeForCompare(entry);
    if (!blocked) return false;
    return contact === blocked || contact.endsWith(blocked) || blocked.endsWith(contact);
  });
}

function getChatId(message) {
  return message?.fromMe ? String(message.to || '') : String(message.from || '');
}

function getSenderId(message, chatId, isGroup) {
  if (isGroup) return String(message?.author || message?.from || '');
  if (message?.fromMe) return String(message?.to || chatId || '');
  return String(message?.from || chatId || '');
}

function findBrowserExecutable() {
  const configured = String(config.browser.executablePath || '').trim();
  if (configured) {
    if (fs.existsSync(configured)) return { path: configured, source: 'PUPPETEER_EXECUTABLE_PATH' };
    logger.warn('PUPPETEER_EXECUTABLE_PATH foi definido, mas o arquivo não existe. Vou tentar detectar automaticamente.', {
      configured,
    });
  }

  const candidates = [];

  if (process.platform === 'win32') {
    const prefixes = [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA,
      process.env.PROGRAMW6432,
    ].filter(Boolean);

    for (const prefix of prefixes) {
      candidates.push(path.join(prefix, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      candidates.push(path.join(prefix, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      candidates.push(path.join(prefix, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    candidates.push('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser');
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    candidates.push('/usr/bin/google-chrome-stable');
    candidates.push('/usr/bin/google-chrome');
    candidates.push('/usr/bin/chromium-browser');
    candidates.push('/usr/bin/chromium');
    candidates.push('/usr/bin/microsoft-edge-stable');
    candidates.push('/usr/bin/microsoft-edge');
    candidates.push('/snap/bin/chromium');
  }

  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        return { path: candidate, source: 'sistema' };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export function createWhatsAppAgent() {
  const store = new ConversationStore({
    maxMessages: config.bot.maxHistoryMessages,
    filePath: config.session.historyFile,
  });

  const lastReplyAt = new Map(); // chatId -> timestamp
  const inflight = new Set(); // chatIds being processed
  const processedIds = new Set(); // message ids already handled
  const sentMessageIds = new Set(); // ids of messages sent by this bot
  const sendingChats = new Set(); // chats with a reply being sent (loop guard)

  const state = {
    status: 'starting', // starting | qr | pairing | authenticated | ready | disconnected | auth_failure
    qr: null,
    qrUpdatedAt: null,
    pairingCode: null,
    pairingNumber: config.whatsapp.pairingNumber || null,
    readyAt: null,
    authenticatedAt: null,
    disconnectedReason: null,
    lastError: null,
    me: null,
    stats: {
      receivedMessages: 0,
      repliedMessages: 0,
      ignoredMessages: 0,
      errors: 0,
      lastMessageAt: null,
      lastReplyAt: null,
    },
  };

  const browser = findBrowserExecutable();

  const puppeteerOptions = {
    headless: config.browser.headless,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
    ],
  };

  if (browser?.path) {
    puppeteerOptions.executablePath = browser.path;
  }

  const clientOptions = {
    authStrategy: new LocalAuth({
      clientId: config.session.name,
      dataPath: './.wwebjs_auth',
    }),
    puppeteer: puppeteerOptions,
    authTimeoutMs: config.whatsapp.authTimeoutMs,
    qrMaxRetries: config.whatsapp.qrMaxRetries,
  };

  if (config.whatsapp.webVersionCacheUrl) {
    clientOptions.webVersionCache = {
      type: 'remote',
      remotePath: config.whatsapp.webVersionCacheUrl,
    };
  }

  const client = new Client(clientOptions);

  function shouldRespond(message) {
    if (!message) return { ok: false, reason: 'empty_message' };

    const chatId = getChatId(message);
    if (!chatId) return { ok: false, reason: 'missing_chat_id' };

    if (isBroadcast(chatId) || isNewsletter(chatId)) {
      return { ok: false, reason: 'broadcast_or_newsletter' };
    }

    if (message.isStatus) {
      return { ok: false, reason: 'status' };
    }

    const isGroup = isGroupChat(chatId);
    if (isGroup && !config.filters.respondGroups) {
      return { ok: false, reason: 'group_disabled' };
    }

    // Aceita apenas mensagens de texto comuns.
    const type = String(message.type || 'chat').toLowerCase();
    if (type !== 'chat') {
      return { ok: false, reason: `unsupported_type:${type}` };
    }

    const body = safeText(message.body);
    if (!body) return { ok: false, reason: 'empty_body' };

    // Ignora mensagens antigas sincronizadas ao conectar.
    const messageTsMs = (Number(message.timestamp) || 0) * 1000;
    if (messageTsMs > 0 && config.limits.ignoreMessagesOlderThanMs > 0) {
      const age = Date.now() - messageTsMs;
      if (age > config.limits.ignoreMessagesOlderThanMs) {
        return { ok: false, reason: 'too_old' };
      }
    }

    const senderId = getSenderId(message, chatId, isGroup);
    const contactNumber = normalizeForCompare(senderId);

    if (isBlockedNumber(contactNumber, config.filters.blockedNumbers)) {
      return { ok: false, reason: 'blocked_number' };
    }

    if (!isAllowedNumber(contactNumber, config.filters.allowedNumbers)) {
      return { ok: false, reason: 'not_in_allowlist' };
    }

    // Prefixo de ativação (ex: !ia)
    let promptText = body;
    if (config.filters.triggerPrefix) {
      const prefix = config.filters.triggerPrefix;
      const lowerBody = body.toLowerCase();
      const lowerPrefix = prefix.toLowerCase();

      if (!lowerBody.startsWith(lowerPrefix)) {
        return { ok: false, reason: 'missing_trigger_prefix' };
      }

      promptText = body.slice(prefix.length).trim();
      if (!promptText) {
        return { ok: false, reason: 'empty_after_prefix' };
      }
    }

    return {
      ok: true,
      chatId,
      isGroup,
      senderId,
      contactNumber,
      promptText,
    };
  }

  function handleCommand(promptText, chatId) {
    const cmd = promptText.trim().toLowerCase();

    if (cmd === '/reset' || cmd === '/limpar' || cmd === '/novo') {
      store.clear(chatId);
      return {
        handled: true,
        reply: '✅ Conversa reiniciada. Como posso te ajudar agora?',
      };
    }

    if (cmd === '/ajuda' || cmd === '/help' || cmd === '/comandos' || cmd === '/menu') {
      return {
        handled: true,
        reply:
          `🤖 *${config.bot.name}*\n\n` +
          'Comandos disponíveis:\n' +
          '• */reset* — limpa o histórico desta conversa\n' +
          '• */ajuda* — mostra esta mensagem\n' +
          '• */status* — mostra o status do bot',
      };
    }

    if (cmd === '/status') {
      const stats = store.stats();
      const ai = getAIInfo();
      return {
        handled: true,
        reply:
          `📊 *Status do bot*\n\n` +
          `• Nome: ${config.bot.name}\n` +
          `• Modelo: ${ai.model}\n` +
          `• Provedor: ${ai.baseURL}\n` +
          `• Conversas em memória: ${stats.chats}\n` +
          `• Mensagens em memória: ${stats.messages}\n` +
          `• Grupos: ${config.filters.respondGroups ? 'ativado' : 'desativado'}\n` +
          `• Prefixo: ${config.filters.triggerPrefix || '(nenhum)'}`,
      };
    }

    return { handled: false };
  }

  async function replyToMessage(message, chatId, text) {
    sendingChats.add(chatId);
    try {
      const sent = await message.reply(text);
      const sentId = sent?.id?._serialized;
      if (sentId) rememberId(sentMessageIds, sentId);
      return sent;
    } finally {
      const timer = setTimeout(() => sendingChats.delete(chatId), 2000);
      if (typeof timer.unref === 'function') timer.unref();
    }
  }

  async function handleMessage(message) {
    if (!message) return;

    const msgId = message?.id?._serialized;
    if (msgId && processedIds.has(msgId)) return;
    if (msgId && sentMessageIds.has(msgId)) return;

    const isFromMe = Boolean(message.fromMe);
    if (isFromMe && !config.filters.respondToSelf) return;

    const decision = shouldRespond(message);
    if (!decision.ok) {
      state.stats.ignoredMessages += 1;
      logger.debug('Mensagem ignorada.', {
        reason: decision.reason,
        from: message.from,
        to: message.to,
        type: message.type,
        fromMe: isFromMe,
      });
      return;
    }

    const { chatId, promptText, contactNumber } = decision;

    // Guarda extra contra loop no modo "responder a si mesmo".
    if (isFromMe && sendingChats.has(chatId)) return;

    if (msgId) rememberId(processedIds, msgId);

    state.stats.receivedMessages += 1;
    state.stats.lastMessageAt = new Date().toISOString();

    // Comandos locais (não chamam IA)
    const command = handleCommand(promptText, chatId);
    if (command.handled) {
      await replyToMessage(message, chatId, command.reply);
      logger.info('Comando executado.', { chatId, command: promptText });
      return;
    }

    // Cooldown por chat
    const last = lastReplyAt.get(chatId) || 0;
    const now = Date.now();
    if (config.limits.cooldownMs > 0 && now - last < config.limits.cooldownMs) {
      logger.debug('Mensagem ignorada por cooldown.', { chatId, cooldownMs: config.limits.cooldownMs });
      return;
    }

    // Evita processamento concorrente no mesmo chat
    if (inflight.has(chatId)) {
      logger.debug('Já existe uma resposta em andamento para este chat.', { chatId });
      return;
    }

    inflight.add(chatId);
    lastReplyAt.set(chatId, now);

    let chat;
    try {
      chat = await message.getChat();

      // Mostra "digitando..." (melhor esforço)
      try {
        await chat.sendStateTyping();
      } catch {
        // ignore
      }

      // Nome do contato (para personalização leve)
      let userName = '';
      try {
        const contact = await message.getContact();
        userName =
          safeText(contact?.pushname) ||
          safeText(contact?.name) ||
          safeText(contact?.shortName) ||
          '';
      } catch {
        // ignore
      }

      const history = store.getMessages(chatId);

      logger.info('Gerando resposta...', {
        chatId,
        from: contactNumber || chatId,
        preview: previewText(promptText, 120),
      });

      const replyText = await generateReply({
        chatId,
        userName,
        userMessage: promptText,
        history,
      });

      const finalText = truncate(replyText, 4000);

      store.append(chatId, 'user', promptText);
      store.append(chatId, 'assistant', finalText);

      await replyToMessage(message, chatId, finalText);

      state.stats.repliedMessages += 1;
      state.stats.lastReplyAt = new Date().toISOString();

      logger.info('Resposta enviada.', { chatId, chars: finalText.length });
    } catch (err) {
      state.stats.errors += 1;
      state.lastError = err?.message || String(err);
      logger.error('Falha ao gerar/enviar resposta.', err);

      const fallback =
        'Desculpe, tive um problema para responder agora. Tente novamente em instantes.';

      try {
        await replyToMessage(message, chatId, fallback);
      } catch (sendErr) {
        logger.error('Falha ao enviar mensagem de erro.', sendErr);
      }
    } finally {
      inflight.delete(chatId);

      if (chat) {
        try {
          await chat.clearState();
        } catch {
          // ignore
        }
      }
    }
  }

  // --- Eventos do cliente WhatsApp ---
  client.on('qr', async (qr) => {
    state.qr = qr;
    state.qrUpdatedAt = new Date().toISOString();

    // Modo código de pareamento (sem escanear QR)
    if (config.whatsapp.pairingNumber) {
      try {
        state.status = 'pairing';
        const code = await client.requestPairingCode(config.whatsapp.pairingNumber, true);
        state.pairingCode = code;

        console.log('');
        console.log('=================================================');
        console.log('  PAREAMENTO POR CÓDIGO (sem QR):');
        console.log(`  Número: +${config.whatsapp.pairingNumber}`);
        console.log(`  CÓDIGO: ${code}`);
        console.log('=================================================');
        console.log('');
        console.log('No celular: WhatsApp > Aparelhos conectados > Conectar um aparelho');
        console.log('Depois toque em "Conectar com número de telefone" e digite o código acima.');
        console.log('');
        return;
      } catch (err) {
        state.lastError = err?.message || String(err);
        logger.warn('Falha ao obter código de pareamento. Vou mostrar o QR Code como fallback.', err);
      }
    }

    state.status = 'qr';
    console.log('');
    console.log('=================================================');
    console.log('  Escaneie este QR Code no WhatsApp:');
    console.log('  Celular > Aparelhos conectados > Conectar');
    console.log('=================================================');
    console.log('');
    qrcode.generate(qr, { small: true });
    console.log('');
    console.log('Aguardando conexão...');
    console.log('');
  });

  client.on('authenticated', () => {
    state.status = 'authenticated';
    state.qr = null;
    state.pairingCode = null;
    state.authenticatedAt = new Date().toISOString();
    logger.info('Autenticado no WhatsApp com sucesso.');
  });

  client.on('auth_failure', (msg) => {
    state.status = 'auth_failure';
    state.lastError = String(msg || 'Falha na autenticação');
    logger.error('Falha na autenticação do WhatsApp.', msg);
  });

  client.on('ready', async () => {
    state.status = 'ready';
    state.qr = null;
    state.pairingCode = null;
    state.readyAt = new Date().toISOString();
    state.lastError = null;

    try {
      const info = client.info;
      const wid = info?.wid?._serialized || info?.wid?.user || '';
      const pushname = info?.pushname || '';
      state.me = { wid, pushname };
    } catch {
      // ignore
    }

    const ai = getAIInfo();
    logger.info(`✅ Bot conectado e pronto! Nome: ${config.bot.name}`);
    logger.info(`IA: ${ai.model} (${ai.baseURL})`);
    logger.info(
      `Grupos: ${config.filters.respondGroups ? 'ativado' : 'desativado'} | Prefixo: ${
        config.filters.triggerPrefix || '(nenhum)'
      } | Auto-resposta: ${config.filters.respondToSelf ? 'ativada' : 'desativada'}`
    );

    const warnings = getConfigWarnings();
    for (const warning of warnings) {
      logger.warn(warning);
    }
  });

  client.on('disconnected', (reason) => {
    const reasonText = String(reason || 'desconhecido');
    state.status = 'disconnected';
    state.disconnectedReason = reasonText;
    state.qr = null;
    state.pairingCode = null;
    logger.warn('WhatsApp desconectado.', { reason: reasonText });

    if (reasonText.toUpperCase() === 'LOGOUT') {
      logger.warn('Sessão deslogada pelo WhatsApp. Será necessário parear novamente (QR/código).');
      logger.warn('Se houver erro EBUSY ao limpar sessão, feche o bot (Ctrl+C), apague a pasta .wwebjs_auth e inicie de novo.');
    }
  });

  client.on('change_state', (st) => {
    logger.debug('Estado do WhatsApp mudou.', { state: st });
  });

  client.on('loading_screen', (percent, message) => {
    logger.info('Carregando WhatsApp Web...', { percent, message });
  });

  // Usa um único listener para evitar duplicidade.
  // - Padrão: só "message" (mensagens recebidas)
  // - Modo teste: "message_create" (inclui mensagens enviadas por você)
  const onMessage = async (message) => {
    try {
      await handleMessage(message);
    } catch (err) {
      state.stats.errors += 1;
      state.lastError = err?.message || String(err);
      logger.error('Erro inesperado ao processar mensagem.', err);
    }
  };

  if (config.filters.respondToSelf) {
    client.on('message_create', onMessage);
  } else {
    client.on('message', onMessage);
  }

  async function start() {
    state.status = 'starting';
    logger.info('Iniciando cliente WhatsApp...');
    if (browser?.path) {
      logger.info(`Usando navegador do ${browser.source}.`, { executablePath: browser.path });
    } else {
      logger.info('Nenhum Chrome/Edge do sistema detectado. Vou usar o Chrome gerenciado pelo Puppeteer.');
    }
    logger.info('Dica: na primeira execução será necessário escanear o QR Code.');
    await client.initialize();
  }

  async function stop() {
    logger.info('Encerrando bot...');
    store.close();
    try {
      await client.destroy();
    } catch (err) {
      logger.warn('Erro ao fechar cliente WhatsApp (pode ser ignorado no shutdown).', err);
    }
  }

  async function requestPairingCodeNow(rawNumber) {
    const number = normalizeNumber(rawNumber);
    if (!number) {
      throw new Error('Informe um nǧmero vǭlido com DDI e DDD (somente nǧmeros). Ex.: 5511999999999');
    }
    if (number.length < 10 || number.length > 15) {
      throw new Error('Nǧmero invǭlido. Use DDI + DDD + nǧmero (ex.: 5511999999999).');
    }
    if (state.status === 'ready' || state.status === 'authenticated') {
      throw new Error('O WhatsApp jǭ estǭ conectado. Nǜo Ǹ preciso gerar c��digo de pareamento.');
    }

    state.pairingNumber = number;
    state.status = 'pairing';
    state.lastError = null;

    try {
      // showNotification=true ajuda a aparecer o prompt no celular em alguns casos
      const code = await client.requestPairingCode(number, true);
      state.pairingCode = code;
      state.qr = null;
      logger.info('C��digo de pareamento gerado (solicitado pelo painel).', { number: `+${number}` });
      return { code, number };
    } catch (err) {
      const message = err?.message || String(err);
      state.lastError = message;
      logger.warn('Falha ao solicitar c��digo de pareamento pelo painel.', { number: `+${number}`, error: message });
      throw new Error(
        `Nǜo foi poss��vel gerar o c��digo agora (${message}). ` +
        'Confirme se o bot estǭ aguardando pareamento (tela de QR/c��digo) e tente novamente.'
      );
    }
  }

  function getState() {
    return {
      ...state,
      stats: { ...state.stats },
      me: state.me ? { ...state.me } : null,
    };
  }

  return { start, stop, client, store, getState, requestPairingCodeNow };
}
