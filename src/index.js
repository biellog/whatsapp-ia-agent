import { config, getConfigWarnings, validateConfig } from './config.js';
import { logger } from './logger.js';
import { createWhatsAppAgent } from './whatsapp.js';
import { createServer } from './server.js';

function printBanner() {
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║      WhatsApp IA Agent - Assistente      ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');
}

async function main() {
  printBanner();

  const errors = validateConfig();
  if (errors.length > 0) {
    for (const err of errors) {
      logger.error(err);
    }
    logger.error('Crie um arquivo .env com base no .env.example e tente novamente.');
    process.exit(1);
  }

  const warnings = getConfigWarnings();
  for (const warning of warnings) {
    logger.warn(warning);
  }

  logger.info('Configuração carregada.', {
    bot: config.bot.name,
    model: config.openai.model,
    baseURL: config.openai.baseURL,
    respondGroups: config.filters.respondGroups,
    triggerPrefix: config.filters.triggerPrefix || '(nenhum)',
    allowedNumbers: config.filters.allowedNumbers.length,
    blockedNumbers: config.filters.blockedNumbers.length,
    port: config.server.port,
    pairingNumber: config.whatsapp.pairingNumber ? '(configurado)' : '(não configurado)',
  });

  const agent = createWhatsAppAgent();
  const server = createServer({ agent });

  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Sinal recebido: ${signal}. Encerrando...`);
    try {
      await server.stop();
    } catch {
      // ignore
    }
    try {
      await agent.stop();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Promessa rejeitada sem tratamento.', reason);
  });

  process.on('uncaughtException', (err) => {
    logger.error('Exceção não tratada.', err);
  });

  await server.start();

  try {
    await agent.start();
  } catch (err) {
    logger.error('Falha ao iniciar o bot do WhatsApp. O painel web continuará ativo.', err);
    logger.error('Corrija o erro e reinicie o processo (Ctrl+C e npm start).');
  }
}

main().catch((err) => {
  logger.error('Falha fatal ao iniciar.', err);
  process.exit(1);
});
