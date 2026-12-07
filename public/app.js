(() => {
  'use strict';

  // -----------------------------
  // State / storage
  // -----------------------------
  const STORAGE_KEY = 'whatsapp-ia-agent-settings-v1';
  const CHAT_KEY = 'whatsapp-ia-agent-chat-v1';

  // URL padrão do deploy na Vercel (modo sem computador). Pode ser alterada em Ajustes.
  const DEFAULT_CLOUD_URL = 'https://whatsapp-ia-agent-alpha.vercel.app';

  const DEFAULT_SETTINGS = {
    serverUrl: '',
    aiBaseUrl: 'https://api.openai.com/v1',
    aiModel: 'gpt-4o-mini',
    aiKey: '',
    botName: 'Assistente',
    systemPrompt:
      'Você é um assistente virtual atencioso e objetivo. Responda em português do Brasil, de forma clara, útil e natural. Se não souber algo, seja honesto.',
  };

  const state = {
    settings: loadSettings(),
    messages: loadChat(),
    activeTab: 'chat',
    sending: false,
    server: {
      ok: false,
      lastCheckedAt: null,
      data: null,
      error: null,
    },
    pollTimer: null,
  };

  // -----------------------------
  // Elements
  // -----------------------------
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const el = {
    chatMessages: $('chatMessages'),
    chatEmpty: $('chatEmpty'),
    chatInput: $('chatInput'),
    btnSend: $('btnSend'),
    btnClearChat: $('btnClearChat'),
    chatModeLabel: $('chatModeLabel'),
    chatStatus: $('chatStatus'),
    chatSubtitle: $('chatSubtitle'),

    statusPillText: $('statusPillText'),
    statusDot: $('statusDot'),

    btnRefreshStatus: $('btnRefreshStatus'),
    waStatusBadge: $('waStatusBadge'),
    connRing: $('connRing'),
    connTitle: $('connTitle'),
    connDesc: $('connDesc'),
    pairingBox: $('pairingBox'),
    pairingCode: $('pairingCode'),
    pairingHelp: $('pairingHelp'),
    qrBox: $('qrBox'),
    qrCanvas: $('qrCanvas'),
    pairNumberInput: $('pairNumberInput'),
    btnRequestPairing: $('btnRequestPairing'),
    pairRequestHelp: $('pairRequestHelp'),
    waMe: $('waMe'),
    waLastUpdate: $('waLastUpdate'),
    waReceived: $('waReceived'),
    waReplied: $('waReplied'),
    convoList: $('convoList'),
    convoCount: $('convoCount'),

    cloudBox: $('cloudBox'),
    cloudStatusLine: $('cloudStatusLine'),
    cloudWebhookUrl: $('cloudWebhookUrl'),
    btnCopyWebhook: $('btnCopyWebhook'),
    cloudHelp: $('cloudHelp'),
    cloudGuideCard: $('cloudGuideCard'),
    pcGuideCard: $('pcGuideCard'),
    waSubtitle: $('waSubtitle'),

    serverUrl: $('serverUrl'),
    aiBaseUrl: $('aiBaseUrl'),
    aiModel: $('aiModel'),
    aiKey: $('aiKey'),
    botName: $('botName'),
    systemPrompt: $('systemPrompt'),
    btnSaveSettings: $('btnSaveSettings'),
    btnTestServer: $('btnTestServer'),
    serverTestResult: $('serverTestResult'),

    toast: $('toast'),
  };

  // -----------------------------
  // Utils
  // -----------------------------
  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
  }

  function loadChat() {
    try {
      const raw = localStorage.getItem(CHAT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .slice(-100);
    } catch {
      return [];
    }
  }

  function saveChat() {
    localStorage.setItem(CHAT_KEY, JSON.stringify(state.messages.slice(-100)));
  }

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function nowLabel() {
    try {
      return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.toast.classList.remove('show'), 2400);
  }

  function setChatStatus(text) {
    el.chatStatus.textContent = text || '';
  }

  function scrollChatToBottom(smooth = true) {
    requestAnimationFrame(() => {
      el.chatMessages.scrollTo({
        top: el.chatMessages.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    });
  }

  function normalizeServerUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    return raw.replace(/\/+$/, '');
  }

  function getServerUrl() {
    const configured = normalizeServerUrl(state.settings.serverUrl);
    if (configured) return configured;

    // Se o app está sendo servido pelo próprio backend, usa same-origin.
    const origin = window.location.origin;
    if (origin && origin.startsWith('http')) {
      // Quando aberto como arquivo (capacitor/file://) origin pode ser "null"
      // ou "file://"; nesse caso não usar.
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        return origin;
      }
    }

    // Fallback para APK/capacitor/file://: usa o deploy na Vercel (modo sem computador).
    return normalizeServerUrl(DEFAULT_CLOUD_URL);
  }

  function isServerMode() {
    return Boolean(getServerUrl());
  }

  function isCloudMode() {
    return Boolean(
      state.server.ok &&
      (state.server.data?.config?.vercel === true || state.server.data?.state?.status === 'cloud')
    );
  }

  function getWebhookUrl() {
    const base = getServerUrl();
    if (!base) {
      const origin = window.location.origin;
      if (origin && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
        return origin.replace(/\/+$/, '') + '/api/whatsapp-webhook';
      }
      return '';
    }
    return base + '/api/whatsapp-webhook';
  }

  function getModeLabel() {
    if (isCloudMode()) return 'nuvem (sem PC)';
    return isServerMode() ? 'servidor' : 'direto no app';
  }

  function updateModeUI() {
    const mode = getModeLabel();
    el.chatModeLabel.textContent = `Modo: ${mode}`;
    const cloud = isCloudMode();
    el.statusPillText.textContent = isServerMode()
      ? (state.server.ok ? (cloud ? 'Vercel conectada (sem PC)' : 'Servidor conectado') : 'Servidor configurado')
      : 'Modo local (IA direta)';

    el.statusDot.className = 'status-dot ' + (isServerMode() ? (state.server.ok ? 'online' : 'warn') : '');
    el.chatSubtitle.textContent = cloud
      ? 'Conectado à Vercel. O chat usa a IA do servidor. Para responder WhatsApp automático, configure a Cloud API no Meta (aba WhatsApp Bot).'
      : (isServerMode()
        ? 'Conectado ao servidor do bot. As mensagens usam a IA configurada no servidor.'
        : 'Modo direto no celular: as respostas usam a chave/modelo salvos em Ajustes (sem WhatsApp).');
  }

  // -----------------------------
  // Tabs
  // -----------------------------
  function setActiveTab(tabName) {
    state.activeTab = tabName;
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    $$('.bottom-nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));

    if (tabName === 'whatsapp') {
      refreshServerState();
    }
  }

  // -----------------------------
  // Chat rendering
  // -----------------------------
  function renderMessages() {
    const messages = state.messages;
    el.chatMessages.innerHTML = '';

    if (!messages.length) {
      el.chatMessages.appendChild(el.chatEmpty);
      el.chatEmpty.style.display = 'block';
      return;
    }

    el.chatEmpty.style.display = 'none';

    for (const msg of messages) {
      el.chatMessages.appendChild(createMessageEl(msg));
    }

    scrollChatToBottom(false);
  }

  function createMessageEl(msg) {
    const wrap = document.createElement('div');
    wrap.className = `msg ${msg.role === 'user' ? 'user' : 'assistant'}`;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.content;

    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const who = msg.role === 'user' ? 'Você' : (state.settings.botName || 'Assistente');
    meta.textContent = `${who} · ${msg.time || ''}`;

    wrap.appendChild(bubble);
    wrap.appendChild(meta);
    return wrap;
  }

  function appendMessage(role, content) {
    const msg = { id: uid(), role, content, time: nowLabel() };
    state.messages.push(msg);
    saveChat();

    if (el.chatEmpty.parentNode === el.chatMessages) {
      el.chatEmpty.style.display = 'none';
    }

    // Se era a primeira mensagem, limpa o empty state
    const empty = el.chatMessages.querySelector('.chat-empty');
    if (empty) empty.style.display = 'none';

    el.chatMessages.appendChild(createMessageEl(msg));
    scrollChatToBottom(true);
    return msg;
  }

  function appendTypingIndicator() {
    const wrap = document.createElement('div');
    wrap.className = 'msg assistant';
    wrap.id = 'typingMsg';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    const dots = document.createElement('div');
    dots.className = 'typing-indicator';
    dots.innerHTML = '<span></span><span></span><span></span>';

    bubble.appendChild(dots);
    wrap.appendChild(bubble);
    el.chatMessages.appendChild(wrap);
    scrollChatToBottom(true);
  }

  function removeTypingIndicator() {
    const node = document.getElementById('typingMsg');
    if (node) node.remove();
  }

  // -----------------------------
  // Chat sending
  // -----------------------------
  async function sendChatMessage() {
    const text = String(el.chatInput.value || '').trim();
    if (!text || state.sending) return;

    el.chatInput.value = '';
    autoResizeTextarea();
    appendMessage('user', text);

    state.sending = true;
    el.btnSend.disabled = true;
    setChatStatus('Gerando resposta...');
    appendTypingIndicator();

    try {
      let reply;
      if (isServerMode()) {
        reply = await sendViaServer(text);
      } else {
        reply = await sendDirectToAI(text);
      }

      removeTypingIndicator();
      appendMessage('assistant', reply || 'Sem resposta.');
      setChatStatus('');
    } catch (err) {
      removeTypingIndicator();
      const message = err?.message || 'Erro ao gerar resposta.';
      appendMessage('assistant', `⚠️ ${message}`);
      setChatStatus('Falha na resposta');
    } finally {
      state.sending = false;
      el.btnSend.disabled = false;
      el.chatInput.focus();
    }
  }

  async function sendViaServer(text) {
    const base = getServerUrl();

    // Envia histórico também (útil no modo serverless/Vercel; no servidor local é opcional)
    const history = state.messages
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        chatId: 'app-mobile',
        userName: 'Usuário do app',
        history,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Erro do servidor (${res.status})`);
    }
    return data.reply;
  }

  async function sendDirectToAI(text) {
    const baseUrl = normalizeServerUrl(state.settings.aiBaseUrl);
    const apiKey = String(state.settings.aiKey || '').trim();
    const model = String(state.settings.aiModel || '').trim() || 'gpt-4o-mini';
    const botName = String(state.settings.botName || '').trim() || 'Assistente';
    const systemPrompt = String(state.settings.systemPrompt || '').trim() || DEFAULT_SETTINGS.systemPrompt;

    if (!apiKey) {
      throw new Error('Configure a chave da API em Ajustes (ou conecte a um servidor).');
    }
    if (!baseUrl) {
      throw new Error('Configure a Base URL da API em Ajustes.');
    }

    const history = state.messages
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    const messages = [
      {
        role: 'system',
        content: `${systemPrompt}\n\nNome do assistente: ${botName}\nCanal: app mobile.\nResponda apenas com a mensagem final.`,
      },
      ...history,
      { role: 'user', content: text },
    ];

    let res;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
          max_tokens: 700,
        }),
      });
    } catch (err) {
      throw new Error(
        'Falha ao conectar na API. Se estiver no navegador/app, o provedor pode bloquear CORS. Use o modo Servidor (backend) para evitar isso.'
      );
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiMsg = data?.error?.message || data?.message || `Erro ${res.status}`;
      throw new Error(apiMsg);
    }

    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('A IA retornou uma resposta vazia.');
    return reply;
  }

  // -----------------------------
  // WhatsApp status
  // -----------------------------
  async function requestPairingCode() {
    const base = getServerUrl();
    if (!base) {
      showToast('Configure a URL do servidor em Ajustes para conectar o WhatsApp.');
      setActiveTab('settings');
      return;
    }

    const number = String(el.pairNumberInput?.value || '').replace(/\D/g, '').trim();
    if (!number) {
      showToast('Digite o número com DDI e DDD (ex.: 5511999999999).');
      el.pairNumberInput?.focus();
      return;
    }

    if (el.btnRequestPairing) el.btnRequestPairing.disabled = true;
    if (el.pairRequestHelp) el.pairRequestHelp.textContent = 'Solicitando código de pareamento ao servidor...';

    try {
      const res = await fetch(`${base}/api/whatsapp/request-pairing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Erro ${res.status}`);
      }

      const code = data.pairingCode || data.state?.pairingCode || '';
      if (code) {
        el.pairingCode.textContent = formatPairingCode(code);
        if (el.pairRequestHelp) {
          el.pairRequestHelp.textContent = `Código gerado para +${data.pairingNumber || number}. Digite no WhatsApp: Aparelhos conectados > Conectar com número de telefone.`;
        }
        showToast('Código de pareamento gerado');
      } else {
        if (el.pairRequestHelp) el.pairRequestHelp.textContent = 'Solicitação enviada. Aguarde o código aparecer...';
        showToast('Solicitação enviada');
      }

      await refreshServerState();
    } catch (err) {
      const msg = err?.message || 'Falha ao solicitar código.';
      if (el.pairRequestHelp) el.pairRequestHelp.textContent = msg;
      showToast(msg);
    } finally {
      if (el.btnRequestPairing) el.btnRequestPairing.disabled = false;
    }
  }

  async function refreshServerState() {
    const base = getServerUrl();
    if (!base) {
      state.server.ok = false;
      state.server.data = null;
      state.server.error = 'Servidor não configurado.';
      renderServerState();
      return;
    }

    try {
      const [stateRes, convRes] = await Promise.all([
        fetch(`${base}/api/state`, { method: 'GET' }),
        fetch(`${base}/api/conversations`, { method: 'GET' }),
      ]);

      const stateData = await stateRes.json().catch(() => ({}));
      const convData = await convRes.json().catch(() => ({}));

      if (!stateRes.ok || !stateData.ok) {
        throw new Error(stateData.error || `Erro ${stateRes.status}`);
      }

      state.server.ok = true;
      state.server.data = { ...stateData, conversationsList: convData.conversations || [] };
      state.server.error = null;
      state.server.lastCheckedAt = new Date().toISOString();
    } catch (err) {
      state.server.ok = false;
      state.server.error = err?.message || 'Falha ao conectar no servidor.';
      state.server.data = null;
    }

    renderServerState();
    updateModeUI();
  }

  function renderServerState() {
    const data = state.server.data;
    const wa = data?.state || null;
    const cloud = Boolean(data?.config?.vercel === true || wa?.status === 'cloud');
    const cloudConfigured = Boolean(data?.config?.cloudApiConfigured || wa?.cloudApiConfigured);

    el.waLastUpdate.textContent = state.server.lastCheckedAt
      ? new Date(state.server.lastCheckedAt).toLocaleString('pt-BR')
      : '—';

    // Webhook URL (útil no modo cloud)
    if (el.cloudWebhookUrl) {
      const webhookUrl = getWebhookUrl();
      el.cloudWebhookUrl.value = webhookUrl || '';
      el.cloudWebhookUrl.placeholder = webhookUrl ? '' : 'Abra o app pela Vercel para ver a URL do webhook';
    }

    if (!getServerUrl()) {
      setConnStatus('warn', 'Servidor não configurado', 'Defina a URL do servidor em Ajustes (ou abra o app pela Vercel) para ativar o modo sem computador.');
      el.waStatusBadge.textContent = 'sem servidor';
      el.waStatusBadge.className = 'badge warn';
      if (el.cloudBox) el.cloudBox.style.display = 'none';
      el.pairingCode.textContent = '— — — — — — — —';
      el.pairingHelp.textContent = 'Configure o servidor para ver o código de pareamento.';
      if (el.btnRequestPairing) el.btnRequestPairing.disabled = true;
      if (el.pairNumberInput) el.pairNumberInput.disabled = true;
      if (el.pairRequestHelp) el.pairRequestHelp.textContent = 'Configure a URL do servidor em Ajustes para conectar pelo celular.';
      el.waMe.textContent = '—';
      el.waReceived.textContent = '0';
      el.waReplied.textContent = '0';
      el.qrBox.style.display = 'none';
      if (el.cloudGuideCard) el.cloudGuideCard.style.display = '';
      if (el.pcGuideCard) el.pcGuideCard.style.display = '';
      renderConversations([]);
      return;
    }

    if (!state.server.ok) {
      setConnStatus('err', 'Sem conexão com o servidor', state.server.error || 'Não foi possível conectar.');
      el.waStatusBadge.textContent = 'offline';
      el.waStatusBadge.className = 'badge err';
      if (el.cloudBox) el.cloudBox.style.display = 'none';
      el.pairingCode.textContent = '— — — — — — — —';
      el.pairingHelp.textContent = 'Verifique se o bot está rodando no PC e se a URL está correta.';
      if (el.btnRequestPairing) el.btnRequestPairing.disabled = true;
      if (el.pairNumberInput) el.pairNumberInput.disabled = true;
      if (el.pairRequestHelp) el.pairRequestHelp.textContent = 'Sem conexão com o servidor. Confira a URL e se o bot está rodando.';
      el.waMe.textContent = '—';
      el.waReceived.textContent = '0';
      el.waReplied.textContent = '0';
      el.qrBox.style.display = 'none';
      if (el.cloudGuideCard) el.cloudGuideCard.style.display = '';
      if (el.pcGuideCard) el.pcGuideCard.style.display = '';
      renderConversations([]);
      return;
    }

    // -----------------
    // CLOUD MODE (Vercel + WhatsApp Cloud API) - sem computador
    // -----------------
    if (cloud) {
      const aiOk = Boolean(data?.ai?.hasApiKey);
      if (cloudConfigured) {
        setConnStatus('ok', 'Modo sem computador ativo', 'A Vercel está online. Quando o webhook da Meta estiver configurado, o bot responde no WhatsApp automaticamente.');
        el.waStatusBadge.textContent = 'cloud ativo';
        el.waStatusBadge.className = 'badge ok';
      } else {
        setConnStatus('warn', 'Vercel online (falta configurar WhatsApp)', 'O painel e o chat IA funcionam aqui. Para responder no WhatsApp sem computador, configure a WhatsApp Cloud API (Meta) e o webhook.');
        el.waStatusBadge.textContent = 'configurar cloud';
        el.waStatusBadge.className = 'badge warn';
      }

      if (el.cloudBox) el.cloudBox.style.display = 'block';
      if (el.cloudStatusLine) {
        const parts = [];
        parts.push(aiOk ? '✅ IA configurada' : '⚠️ IA sem chave (configure OPENAI_API_KEY na Vercel)');
        parts.push(cloudConfigured ? '✅ WhatsApp Cloud API configurada' : '⚠️ WhatsApp Cloud API faltando (WHATSAPP_TOKEN / PHONE_NUMBER_ID / VERIFY_TOKEN)');
        el.cloudStatusLine.textContent = parts.join(' • ');
        el.cloudStatusLine.className = 'cloud-status-line ' + (cloudConfigured && aiOk ? 'ok' : 'warn');
      }
      if (el.cloudHelp) {
        el.cloudHelp.textContent = cloudConfigured
          ? 'Webhook pronto. No Meta for Developers, confirme a URL e o VERIFY_TOKEN e assine o evento messages.'
          : 'Cole esta URL no Meta for Developers (WhatsApp > Configuração > Webhook). Use o mesmo WHATSAPP_VERIFY_TOKEN que você colocou na Vercel.';
      }

      // Esconde controles do modo PC/WhatsApp Web
      if (el.pairingBox) el.pairingBox.style.display = 'none';
      if (el.pairRequestBox) el.pairRequestBox.style.display = 'none';
      el.qrBox.style.display = 'none';
      if (el.btnRequestPairing) el.btnRequestPairing.disabled = true;
      if (el.pairNumberInput) el.pairNumberInput.disabled = true;

      // Mostra guia cloud e esconde guia PC por padrão
      if (el.cloudGuideCard) el.cloudGuideCard.style.display = '';
      if (el.pcGuideCard) el.pcGuideCard.style.display = 'none';

      el.waMe.textContent = cloudConfigured ? 'WhatsApp Cloud API (Meta)' : 'Aguardando configuração';
      el.waReceived.textContent = '—';
      el.waReplied.textContent = '—';
      renderConversations([]);
      return;
    }

    // -----------------
    // PC/VPS MODE (WhatsApp Web / QR / pairing code)
    // -----------------
    if (el.cloudBox) el.cloudBox.style.display = 'none';
    if (el.pairingBox) el.pairingBox.style.display = '';
    if (el.pairRequestBox) el.pairRequestBox.style.display = '';
    if (el.cloudGuideCard) el.cloudGuideCard.style.display = '';
    if (el.pcGuideCard) el.pcGuideCard.style.display = '';

    const status = wa?.status || 'desconhecido';
    const statusMap = {
      ready: { badge: 'conectado', cls: 'ok', title: 'WhatsApp conectado', desc: 'O bot está pronto e respondendo mensagens.' },
      authenticated: { badge: 'autenticando', cls: 'warn', title: 'Autenticado', desc: 'Sessão autenticada. Aguardando o WhatsApp ficar pronto...' },
      qr: { badge: 'aguardando qr', cls: 'warn', title: 'Aguardando QR Code', desc: 'Escaneie o QR Code com o WhatsApp.' },
      pairing: { badge: 'aguardando código', cls: 'warn', title: 'Aguardando pareamento', desc: 'Digite o código no WhatsApp para conectar (sem QR).' },
      starting: { badge: 'iniciando', cls: 'warn', title: 'Iniciando...', desc: 'O bot está iniciando o WhatsApp Web.' },
      disconnected: { badge: 'desconectado', cls: 'err', title: 'Desconectado', desc: `Motivo: ${wa?.disconnectedReason || 'desconhecido'}.` },
      auth_failure: { badge: 'falha auth', cls: 'err', title: 'Falha na autenticação', desc: wa?.lastError || 'Não foi possível autenticar.' },
      cloud: { badge: 'modo cloud', cls: 'warn', title: 'Rodando na nuvem (Vercel)', desc: 'Use a configuração Cloud API para operar sem computador.' },
    };

    const meta = statusMap[status] || { badge: status, cls: 'warn', title: 'Status: ' + status, desc: 'Aguardando atualização.' };
    el.waStatusBadge.textContent = meta.badge;
    el.waStatusBadge.className = `badge ${meta.cls}`;
    setConnStatus(meta.cls, meta.title, meta.desc);

    // Preenche o número de pareamento no formulário (se estiver vazio)
    if (el.pairNumberInput && !el.pairNumberInput.value && wa?.pairingNumber) {
      el.pairNumberInput.value = String(wa.pairingNumber);
    }

    const connectedWa = status === 'ready' || status === 'authenticated';
    const serverAvailable = Boolean(getServerUrl() && state.server.ok);
    const canPair = serverAvailable && !connectedWa;
    if (el.btnRequestPairing) el.btnRequestPairing.disabled = !canPair;
    if (el.pairNumberInput) el.pairNumberInput.disabled = !canPair;
    if (el.pairRequestHelp && connectedWa) {
      el.pairRequestHelp.textContent = 'WhatsApp já conectado. Para parear outro número, desconecte a sessão no servidor e reinicie o bot.';
    } else if (el.pairRequestHelp) {
      el.pairRequestHelp.textContent = 'Funciona quando o bot está rodando no servidor/PC e aguardando conexão.';
    }

    // Pairing code
    if (wa?.pairingCode) {
      el.pairingCode.textContent = formatPairingCode(wa.pairingCode);
      el.pairingHelp.textContent = `Número: +${wa.pairingNumber || '—'}. No WhatsApp: Aparelhos conectados > Conectar com número de telefone.`;
    } else if (status === 'pairing') {
      el.pairingCode.textContent = 'Gerando código...';
      el.pairingHelp.textContent = 'Aguarde, o bot está solicitando o código de pareamento.';
    } else if (status === 'ready') {
      el.pairingCode.textContent = '✓ Conectado';
      el.pairingHelp.textContent = 'O WhatsApp já está conectado. Não é necessário parear.';
    } else {
      el.pairingCode.textContent = '— — — — — — — —';
      el.pairingHelp.textContent = wa?.pairingNumber
        ? `Quando o bot iniciar, o código aparecerá aqui para o número +${wa.pairingNumber}.`
        : 'Configure WA_PAIRING_NUMBER no .env do bot para usar código de pareamento (sem QR).';
    }

    // QR fallback
    if (wa?.qr && status !== 'ready') {
      el.qrBox.style.display = 'block';
      renderQr(wa.qr);
    } else {
      el.qrBox.style.display = 'none';
    }

    // Info
    const me = wa?.me;
    el.waMe.textContent = me ? (me.pushname ? `${me.pushname} (${me.wid || ''})` : (me.wid || '—')) : '—';
    el.waReceived.textContent = String(wa?.stats?.receivedMessages || 0);
    el.waReplied.textContent = String(wa?.stats?.repliedMessages || 0);

    renderConversations(data?.conversationsList || []);
  }

  function setConnStatus(kind, title, desc) {
    el.connRing.className = `conn-ring ${kind || ''}`.trim();
    el.connTitle.textContent = title;
    el.connDesc.textContent = desc;
  }

  function formatPairingCode(code) {
    const clean = String(code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!clean) return '— — — — — — — —';
    // Format as XXXX-XXXX for readability
    return clean.match(/.{1,4}/g)?.join('-') || clean;
  }

  function renderQr(text) {
    if (!el.qrCanvas) return;
    try {
      if (window.QRCode && typeof window.QRCode.toCanvas === 'function') {
        window.QRCode.toCanvas(el.qrCanvas, text, {
          width: 220,
          margin: 1,
          color: { dark: '#111b21', light: '#ffffff' },
        }, (err) => {
          if (err) console.warn('QR render error:', err);
        });
      } else {
        // Fallback: draw message
        const ctx = el.qrCanvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, el.qrCanvas.width, el.qrCanvas.height);
        ctx.fillStyle = '#111';
        ctx.font = '14px sans-serif';
        ctx.fillText('QR indisponível aqui.', 20, 120);
      }
    } catch (err) {
      console.warn('QR render error:', err);
    }
  }

  function renderConversations(list) {
    const items = Array.isArray(list) ? list : [];
    el.convoCount.textContent = String(items.length);
    el.convoList.innerHTML = '';

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state small';
      empty.textContent = 'Nenhuma conversa ainda.';
      el.convoList.appendChild(empty);
      return;
    }

    for (const convo of items.slice(0, 30)) {
      const item = document.createElement('div');
      item.className = 'convo-item';

      const top = document.createElement('div');
      top.className = 'convo-top';

      const id = document.createElement('div');
      id.className = 'convo-id';
      id.textContent = formatChatId(convo.chatId);

      const time = document.createElement('div');
      time.className = 'convo-time';
      time.textContent = convo.updatedAt ? formatDate(convo.updatedAt) : '';

      top.appendChild(id);
      top.appendChild(time);

      const preview = document.createElement('div');
      preview.className = 'convo-preview';
      const role = convo.lastMessage?.role === 'assistant' ? '🤖 ' : '👤 ';
      preview.textContent = convo.lastMessage ? `${role}${convo.lastMessage.content}` : 'Sem mensagens';

      item.appendChild(top);
      item.appendChild(preview);
      el.convoList.appendChild(item);
    }
  }

  function formatChatId(chatId) {
    const raw = String(chatId || '');
    if (raw === 'app-mobile') return '📱 Chat do app (teste)';
    if (raw === 'painel-teste') return '🖥️ Painel (teste)';
    return raw.replace(/@c\.us$/, '').replace(/@g\.us$/, ' (grupo)').replace(/@lid$/, '');
  }

  function formatDate(value) {
    try {
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  // -----------------------------
  // Settings
  // -----------------------------
  function loadSettingsIntoForm() {
    el.serverUrl.value = state.settings.serverUrl || '';
    el.aiBaseUrl.value = state.settings.aiBaseUrl || '';
    el.aiModel.value = state.settings.aiModel || '';
    el.aiKey.value = state.settings.aiKey || '';
    el.botName.value = state.settings.botName || '';
    el.systemPrompt.value = state.settings.systemPrompt || '';
  }

  function readSettingsFromForm() {
    state.settings.serverUrl = normalizeServerUrl(el.serverUrl.value);
    state.settings.aiBaseUrl = normalizeServerUrl(el.aiBaseUrl.value) || DEFAULT_SETTINGS.aiBaseUrl;
    state.settings.aiModel = String(el.aiModel.value || '').trim() || DEFAULT_SETTINGS.aiModel;
    state.settings.aiKey = String(el.aiKey.value || '').trim();
    state.settings.botName = String(el.botName.value || '').trim() || DEFAULT_SETTINGS.botName;
    state.settings.systemPrompt = String(el.systemPrompt.value || '').trim() || DEFAULT_SETTINGS.systemPrompt;
  }

  async function saveSettingsFromForm() {
    readSettingsFromForm();
    saveSettings();
    updateModeUI();
    showToast('Ajustes salvos');
    await refreshServerState();
  }

  async function testServerConnection() {
    readSettingsFromForm();
    const base = getServerUrl();
    el.serverTestResult.className = 'test-result';
    el.serverTestResult.textContent = 'Testando conexão...';

    if (!base) {
      el.serverTestResult.className = 'test-result err';
      el.serverTestResult.textContent = 'Informe a URL do servidor (ou abra o app pelo servidor).';
      return;
    }

    try {
      const res = await fetch(`${base}/api/health`, { method: 'GET' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      el.serverTestResult.className = 'test-result ok';
      el.serverTestResult.textContent = `Conectado com sucesso em ${base}`;
      state.server.ok = true;
      updateModeUI();
    } catch (err) {
      el.serverTestResult.className = 'test-result err';
      el.serverTestResult.textContent = `Falha ao conectar: ${err?.message || err}`;
      state.server.ok = false;
      updateModeUI();
    }
  }

  // -----------------------------
  // UI helpers
  // -----------------------------
  function autoResizeTextarea() {
    el.chatInput.style.height = 'auto';
    el.chatInput.style.height = Math.min(el.chatInput.scrollHeight, 180) + 'px';
  }

  function clearChat() {
    if (!state.messages.length) return;
    state.messages = [];
    saveChat();
    renderMessages();
    showToast('Conversa limpa');
  }

  // -----------------------------
  // Events
  // -----------------------------
  function bindEvents() {
    // Tabs
    $$('.nav-btn, .bottom-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
    });

    // Chat
    el.btnSend.addEventListener('click', sendChatMessage);
    el.btnClearChat.addEventListener('click', clearChat);

    el.chatInput.addEventListener('input', autoResizeTextarea);
    el.chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
      }
    });

    // Quick prompts
    $$('.chip[data-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => {
        el.chatInput.value = chip.dataset.prompt || '';
        autoResizeTextarea();
        el.chatInput.focus();
      });
    });

    // WhatsApp
    if (el.btnCopyWebhook) {
      el.btnCopyWebhook.addEventListener('click', async () => {
        const url = (el.cloudWebhookUrl && el.cloudWebhookUrl.value) || getWebhookUrl();
        if (!url) { showToast('Abra o app pela Vercel para copiar a URL do webhook.'); return; }
        try {
          await navigator.clipboard.writeText(url);
          showToast('URL do webhook copiada!');
        } catch {
          try {
            el.cloudWebhookUrl.focus();
            el.cloudWebhookUrl.select();
            document.execCommand('copy');
            showToast('URL do webhook copiada!');
          } catch {
            showToast('Não foi possível copiar automaticamente. Copie manualmente.');
          }
        }
      });
    }
    el.btnRefreshStatus.addEventListener('click', async () => {
      el.btnRefreshStatus.disabled = true;
      try {
        await refreshServerState();
        showToast('Status atualizado');
      } finally {
        el.btnRefreshStatus.disabled = false;
      }
    });

    if (el.btnRequestPairing) {
      el.btnRequestPairing.addEventListener('click', requestPairingCode);
    }
    if (el.pairNumberInput) {
      el.pairNumberInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          requestPairingCode();
        }
      });
    }

    // Settings
    el.btnSaveSettings.addEventListener('click', saveSettingsFromForm);
    el.btnTestServer.addEventListener('click', testServerConnection);

    // Auto-save on blur for convenience
    [el.serverUrl, el.aiBaseUrl, el.aiModel, el.aiKey, el.botName, el.systemPrompt].forEach((input) => {
      input.addEventListener('change', () => {
        readSettingsFromForm();
        saveSettings();
        updateModeUI();
      });
    });
  }

  // -----------------------------
  // Polling
  // -----------------------------
  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(() => {
      if (state.activeTab === 'whatsapp') {
        refreshServerState();
      }
    }, 5000);
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  // -----------------------------
  // Init
  // -----------------------------
  function init() {
    loadSettingsIntoForm();
    renderMessages();
    updateModeUI();
    bindEvents();
    autoResizeTextarea();
    startPolling();

    // Se já tiver serverUrl ou estiver hospedado no servidor, tenta carregar status
    if (isServerMode()) {
      refreshServerState();
    } else {
      renderServerState();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
