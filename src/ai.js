import OpenAI from 'openai';
import { config } from './config.js';
import { logger } from './logger.js';

let client;

function getClient() {
  if (!client) {
    client = new OpenAI({
      apiKey: config.openai.apiKey,
      baseURL: config.openai.baseURL,
      timeout: config.openai.timeoutMs,
    });
  }
  return client;
}

function buildSystemPrompt(userName) {
  const parts = [config.bot.systemPrompt];

  parts.push(`Nome do assistente: ${config.bot.name}`);
  parts.push('Canal: WhatsApp.');

  if (userName) {
    parts.push(`Nome do contato (use apenas se for natural): ${userName}`);
  }

  parts.push(
    'Importante: responda apenas com a mensagem final para o usuário, sem prefixos como "Assistente:".'
  );

  return parts.join('\n\n');
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim()
    )
    .map((m) => ({ role: m.role, content: m.content.trim() }));
}

function describeAIError(err) {
  const status = err?.status ?? err?.response?.status;
  const apiMessage =
    err?.error?.message ||
    err?.response?.data?.error?.message ||
    err?.message ||
    String(err);

  if (status === 401) {
    return `Falha de autenticação na API de IA (401). Verifique a OPENAI_API_KEY. Detalhe: ${apiMessage}`;
  }
  if (status === 429) {
    return `Limite/quota da API de IA atingido (429). Verifique créditos/plano/rate limit. Detalhe: ${apiMessage}`;
  }
  if (status === 404) {
    return `Modelo/endpoint não encontrado (404). Verifique OPENAI_MODEL e OPENAI_BASE_URL. Detalhe: ${apiMessage}`;
  }
  if (status === 400) {
    return `Requisição inválida para a API de IA (400). Verifique modelo/parâmetros. Detalhe: ${apiMessage}`;
  }
  if (err?.code === 'ECONNREFUSED' || err?.cause?.code === 'ECONNREFUSED') {
    return `Não foi possível conectar na API de IA (conexão recusada). Verifique OPENAI_BASE_URL. Detalhe: ${apiMessage}`;
  }
  if (err?.code === 'ENOTFOUND' || err?.cause?.code === 'ENOTFOUND') {
    return `Não foi possível resolver o endereço da API de IA (DNS). Verifique OPENAI_BASE_URL/internet. Detalhe: ${apiMessage}`;
  }
  if (err?.name === 'AbortError' || /timeout/i.test(String(apiMessage))) {
    return `Tempo esgotado ao chamar a API de IA. Tente aumentar AI_TIMEOUT_MS. Detalhe: ${apiMessage}`;
  }

  return `Erro ao chamar API de IA${status ? ` (${status})` : ''}: ${apiMessage}`;
}

export async function generateReply({ chatId, userName, userMessage, history }) {
  const safeUserMessage = String(userMessage ?? '').trim();
  if (!safeUserMessage) {
    throw new Error('Mensagem do usuário vazia.');
  }

  const safeHistory = sanitizeHistory(history);
  const messages = [
    { role: 'system', content: buildSystemPrompt(userName) },
    ...safeHistory,
    { role: 'user', content: safeUserMessage },
  ];

  logger.debug('Enviando mensagem para IA.', {
    chatId,
    model: config.openai.model,
    historyCount: safeHistory.length,
    chars: safeUserMessage.length,
  });

  let completion;
  try {
    completion = await getClient().chat.completions.create({
      model: config.openai.model,
      messages,
      temperature: config.openai.temperature,
      max_tokens: config.openai.maxTokens,
    });
  } catch (err) {
    const friendly = describeAIError(err);
    logger.error('Erro na chamada da IA.', {
      chatId,
      model: config.openai.model,
      baseURL: config.openai.baseURL,
      status: err?.status ?? err?.response?.status,
      code: err?.code,
      type: err?.type,
      message: err?.message,
    });
    throw new Error(friendly, { cause: err });
  }

  const text = completion?.choices?.[0]?.message?.content;
  const reply = typeof text === 'string' ? text.trim() : '';

  if (!reply) {
    const finishReason = completion?.choices?.[0]?.finish_reason;
    throw new Error(
      `Resposta vazia da IA${finishReason ? ` (finish_reason: ${finishReason})` : ''}.`
    );
  }

  return reply;
}

export function getAIInfo() {
  return {
    baseURL: config.openai.baseURL,
    model: config.openai.model,
    hasApiKey: Boolean(config.openai.apiKey),
  };
}
