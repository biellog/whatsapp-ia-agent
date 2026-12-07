# WhatsApp IA Agent

Agente de respostas automÃ¡ticas para WhatsApp com IA + **painel web/mobile** (APK) para controlar e testar no celular.

Ele conecta no seu WhatsApp via **WhatsApp Web** e responde usando um modelo de linguagem (OpenAI ou qualquer API compatÃ­vel).

## O que este projeto faz

- Conecta ao WhatsApp pelo navegador (sessÃ£o salva localmente).
- Conecta por **cÃ³digo de pareamento** (sem precisar escanear QR no celular) ou por QR Code.
- Responde mensagens automaticamente com IA.
- MantÃ©m **contexto por conversa** (histÃ³rico), para respostas mais naturais.
- Traz um **painel web/app** para abrir no celular:
  - chat para testar a IA
  - status do WhatsApp + cÃ³digo de pareamento
  - lista de conversas
  - configuraÃ§Ãµes
- Pode gerar **APK Android** via GitHub Actions.
- Inclui comandos Ãºteis no WhatsApp: `/reset`, `/ajuda`, `/status`.

## Recursos

- âœ… Login por **cÃ³digo de pareamento** (sem QR) ou QR Code
- âœ… SessÃ£o persistente (nÃ£o precisa parear sempre)
- âœ… Respostas com IA (OpenAI, Groq, OpenRouter, LM Studio, Ollama etc.)
- âœ… MemÃ³ria por conversa (com limite configurÃ¡vel)
- âœ… Filtro por nÃºmeros permitidos/bloqueados
- âœ… Modo grupo (opcional) + prefixo de ativaÃ§Ã£o (ex: `!ia`)
- âœ… Cooldown anti-spam
- âœ… Ignora mensagens antigas ao iniciar
- âœ… Comandos locais (`/reset`, `/ajuda`, `/status`)
- âœ… Painel web/mobile para celular (chat + status + conversas)
- âœ… Build de APK Android pelo GitHub Actions
- âœ… Fallback seguro quando a IA falhar
- âœ… Logs claros e encerramento gracioso

## Requisitos

- **Node.js 18+** (recomendado: 20+)
- Uma conta de WhatsApp para conectar
- Uma chave de API de IA (ou um provedor local compatÃ­vel com OpenAI)

> Na primeira instalaÃ§Ã£o, o `whatsapp-web.js` pode baixar o Chromium via Puppeteer (pode demorar).  
> Se vocÃª jÃ¡ tem **Google Chrome** ou **Microsoft Edge** instalado, o projeto tenta usar automaticamente (sem precisar desse download).

## InstalaÃ§Ã£o

No terminal, dentro da pasta do projeto:

```bash
npm install
```

## ConfiguraÃ§Ã£o

1. Copie o arquivo de exemplo:

   **Windows (PowerShell):**
   ```powershell
   Copy-Item .env.example .env
   ```

   **Linux/macOS:**
   ```bash
   cp .env.example .env
   ```

2. Edite o `.env` e configure sua chave:

   ```env
   OPENAI_API_KEY=sua_chave_aqui
   OPENAI_BASE_URL=https://api.openai.com/v1
   OPENAI_MODEL=gpt-4o-mini
   ```

### VariÃ¡veis principais

| VariÃ¡vel | DescriÃ§Ã£o | PadrÃ£o |
|---|---|---|
| `OPENAI_API_KEY` | Chave da API (obrigatÃ³ria) | *(vazio)* |
| `OPENAI_BASE_URL` | URL base da API compatÃ­vel com OpenAI | `https://api.openai.com/v1` |
| `OPENAI_MODEL` | Modelo a usar | `gpt-4o-mini` |
| `BOT_NAME` | Nome do assistente | `Assistente` |
| `SYSTEM_PROMPT` | Personalidade/regras do agente (texto) | Prompt padrÃ£o interno |
| `MAX_HISTORY_MESSAGES` | Quantidade de mensagens de contexto por chat | `20` |
| `AI_TIMEOUT_MS` | Timeout da resposta da IA (ms) | `30000` |
| `AI_MAX_TOKENS` | Limite de tokens da resposta | `700` |
| `AI_TEMPERATURE` | Criatividade da resposta (0.0 a 2.0) | `0.7` |
| `ALLOWED_NUMBERS` | SÃ³ responde estes nÃºmeros (DDI+DDD+nÃºmero) | *(vazio = todos)* |
| `BLOCKED_NUMBERS` | Nunca responde estes nÃºmeros | *(vazio)* |
| `RESPOND_GROUPS` | Responder grupos (`true/false`) | `false` |
| `TRIGGER_PREFIX` | SÃ³ responde se comeÃ§ar com o prefixo (ex: `!ia`) | *(vazio)* |
| `RESPOND_TO_SELF` | Responder mensagens enviadas por vocÃª (teste) | `false` |
| `COOLDOWN_MS` | Intervalo mÃ­nimo entre respostas por chat | `3000` |
| `IGNORE_MESSAGES_OLDER_THAN_MS` | Ignora mensagens antigas ao iniciar | `60000` |
| `SESSION_NAME` | Nome da sessÃ£o local do WhatsApp | `whatsapp-ia-agent` |
| `HISTORY_FILE` | Arquivo do histÃ³rico (`none` desativa) | `./data/history.json` |
| `PUPPETEER_EXECUTABLE_PATH` | Caminho do Chrome/Edge (opcional; vazio = detectar automaticamente) | *(vazio)* |
| `PUPPETEER_HEADLESS` | Rodar navegador em segundo plano (`true/false`) | `true` |
| `LOG_LEVEL` | `debug`, `info`, `warn`, `error` | `info` |

## Como rodar

```bash
npm start
```

Na primeira execuÃ§Ã£o vocÃª precisa parear o WhatsApp (uma vez sÃ³).

### OpÃ§Ã£o A â€” CÃ³digo de pareamento (recomendado, sem QR)

1. No `.env`, defina seu nÃºmero com DDI:
   ```env
   WA_PAIRING_NUMBER=5511999999999
   ```
2. Rode `npm start`.
3. O terminal vai mostrar um **cÃ³digo de pareamento**.
4. No celular: **WhatsApp > Aparelhos conectados > Conectar um aparelho > Conectar com nÃºmero de telefone**.
5. Digite o cÃ³digo.

### OpÃ§Ã£o B â€” QR Code

1. Deixe `WA_PAIRING_NUMBER` vazio.
2. Rode `npm start`.
3. Escaneie o QR Code no WhatsApp (**Aparelhos conectados > Conectar um aparelho**).

Depois de conectar, o bot ficarÃ¡ online e comeÃ§arÃ¡ a responder.

Para parar: `Ctrl + C`.

## Comandos no WhatsApp

Envie estas mensagens no chat com o bot:

- `/reset` â€” limpa o histÃ³rico daquela conversa (o bot "esquece" o contexto)
- `/ajuda` â€” mostra os comandos
- `/status` â€” mostra modelo, status e estatÃ­sticas

## Personalizando o agente

### OpÃ§Ã£o 1: pelo `.env` (rÃ¡pido)

Defina `SYSTEM_PROMPT` com as instruÃ§Ãµes do seu agente. Exemplo:

```env
SYSTEM_PROMPT=VocÃª Ã© o atendente virtual da Loja Exemplo. Responda de forma educada, objetiva e em portuguÃªs. HorÃ¡rio: seg-sex 9h-18h. NÃ£o invente preÃ§os; se nÃ£o souber, peÃ§a para falar com um humano.
```

### OpÃ§Ã£o 2: no cÃ³digo (mais completo)

Edite o `DEFAULT_SYSTEM_PROMPT` em [`src/config.js`](./src/config.js). Isso Ã© melhor para prompts longos.

## Usando com outros provedores (compatÃ­veis com OpenAI)

Como o projeto usa o padrÃ£o da API OpenAI, vocÃª pode trocar o provedor mudando `OPENAI_BASE_URL`, `OPENAI_MODEL` e `OPENAI_API_KEY`.

### Groq

```env
OPENAI_API_KEY=sua_chave_groq
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=llama-3.3-70b-versatile
```

### OpenRouter

```env
OPENAI_API_KEY=sua_chave_openrouter
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_MODEL=openai/gpt-4o-mini
```

### LM Studio (local)

```env
OPENAI_API_KEY=local
OPENAI_BASE_URL=http://localhost:1234/v1
OPENAI_MODEL=nome-do-modelo-no-lm-studio
```

### Ollama (local, endpoint compatÃ­vel)

```env
OPENAI_API_KEY=ollama
OPENAI_BASE_URL=http://localhost:11434/v1
OPENAI_MODEL=llama3.1
```

> O nome do campo continua `OPENAI_*` por compatibilidade, mas funciona com qualquer provedor que siga o padrÃ£o da API OpenAI.

## Dicas de uso

- **Teste com seguranÃ§a:** configure `ALLOWED_NUMBERS` com o seu nÃºmero para o bot responder sÃ³ vocÃª.
- **Evitar spam em grupos:** mantenha `RESPOND_GROUPS=false` ou use `TRIGGER_PREFIX=!ia`.
- **Auto-teste no "Mensagem para mim mesmo":** use `RESPOND_TO_SELF=true` e defina um `TRIGGER_PREFIX` (ex: `!ia`) para evitar loop.
- **Resetar sessÃ£o do WhatsApp:** apague a pasta `.wwebjs_auth/` e escaneie o QR Code novamente.
- **Limpar memÃ³ria:** apague `data/history.json` ou use `/reset` no chat.

## Painel no celular (app/web)

Ao rodar `npm start`, o servidor tambÃ©m sobe o painel web.

- No PC: abra `http://localhost:3000`
- No celular (mesma rede Wi-Fi): abra `http://IP-DO-SEU-PC:3000`

O painel permite:
- conversar com a IA (teste)
- ver status do WhatsApp
- ver cÃ³digo de pareamento
- ver conversas recentes
- salvar configuraÃ§Ãµes no aparelho

## Deploy na Vercel (gratuito, com limites)

DÃ¡ para subir o **painel/app + API de chat** na Vercel (plano gratuito).  
âš ï¸ **Importante:** na Vercel **nÃ£o** roda o bot do WhatsApp Web 24/7 (porque Ã© serverless). O que funciona na Vercel:

- âœ… Painel web (app)
- âœ… Chat com IA via `/api/chat` (com sua chave nas Environment Variables)
- âœ… Limites bÃ¡sicos (rate limit / max tokens / timeout)
- âŒ ConexÃ£o contÃ­nua do WhatsApp Web (esse parte rode no PC/VPS com `npm start`)

### Como subir

1. Suba este projeto no GitHub.
2. Na Vercel, clique em **Add New Project** e importe o repositÃ³rio.
3. Configure as Environment Variables na Vercel:
   - `OPENAI_API_KEY` (obrigatÃ³ria)
   - `OPENAI_MODEL` (opcional, ex: `gpt-4o-mini`)
   - `OPENAI_BASE_URL` (opcional)
   - `SYSTEM_PROMPT` (opcional)
   - `BOT_NAME` (opcional)
4. Deploy.

Depois do deploy, abra a URL da Vercel no celular e use o painel/chat.

### Limites (modo Vercel)

- FunÃ§Ã£o serverless com `maxDuration: 10s`
- Rate limit simples por IP (best-effort): ~15 req/min
- HistÃ³rico enviado pelo app (limitado) â€” sem persistÃªncia no servidor
- Para WhatsApp automÃ¡tico de verdade, use o bot local/VPS

## APK Android (build pelo GitHub)

O projeto jÃ¡ inclui:
- `public/` (app mobile)
- `capacitor.config.json`
- workflow: `.github/workflows/build-apk.yml`

### Gerar APK pelo GitHub Actions (recomendado)

1. Suba este projeto para um repositÃ³rio no GitHub.
2. No GitHub, vÃ¡ em **Actions**.
3. Execute o workflow **Build Android APK** (ou faÃ§a push na `main/master`).
4. Baixe o artifact `whatsapp-ia-agent-debug-apk` (arquivo `.apk`).

### Gerar APK localmente (opcional)

Requisitos: Node.js, Android Studio/SDK, Java 17.

```bash
npm install
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

O APK sai em: `android/app/build/outputs/apk/debug/app-debug.apk`

### Como usar o APK
### Como usar o APK

- O app abre no celular como painel/chat.
- **Modo direto (sem servidor):** configure a chave/modelo em Ajustes e use o chat de IA no proprio app.
- **Modo servidor (bot WhatsApp):** em Ajustes, coloque a URL do servidor (ex.: `http://192.168.0.10:3000`) para ver status do bot, conversas e conectar o WhatsApp.

### Conectar o WhatsApp pelo celular (sem QR, recomendado)

1. No PC/VPS, inicie o bot: `npm start` (a conexao do WhatsApp precisa rodar no servidor).
2. No celular, abra o APK/app e va em **Ajustes** > coloque a URL do servidor (ex.: `http://IP-DO-PC:3000`) > Salvar/Testar.
3. Va na aba **WhatsApp** > digite seu numero com DDI+DDD (ex.: `5511999999999`) > toque em **Gerar codigo**.
4. No WhatsApp do celular: **Aparelhos conectados > Conectar um aparelho > Conectar com numero de telefone** e digite o codigo mostrado no app.

Se preferir, voce tambem pode configurar `WA_PAIRING_NUMBER` no `.env` do servidor para o codigo ser gerado automaticamente na inicializacao.

- **Importante:** o robo que responde no WhatsApp automaticamente roda no backend (PC/VPS). O APK e o painel/controle (e tambem chat de teste da IA).

## Estrutura do projeto

```text
whatsapp-ia-agent/
â”œâ”€â”€ .env.example                 # Exemplo de configuraÃ§Ã£o
â”œâ”€â”€ .gitignore
â”œâ”€â”€ capacitor.config.json        # Config do app Android (Capacitor)
â”œâ”€â”€ package.json
â”œâ”€â”€ README.md
â”œâ”€â”€ .github/
â”‚   â””â”€â”€ workflows/
â”‚       â””â”€â”€ build-apk.yml        # Build do APK no GitHub Actions
â”œâ”€â”€ public/                      # App web/mobile (painel)
â”‚   â”œâ”€â”€ index.html
â”‚   â”œâ”€â”€ styles.css
â”‚   â”œâ”€â”€ app.js
â”‚   â”œâ”€â”€ manifest.webmanifest
â”‚   â””â”€â”€ icon.svg
â””â”€â”€ src/
    â”œâ”€â”€ index.js                 # Ponto de entrada (bot + servidor web)
    â”œâ”€â”€ server.js                # API/painel web local
    â”œâ”€â”€ config.js                # Carrega e valida configuraÃ§Ãµes do .env
    â”œâ”€â”€ logger.js                # Logger simples com nÃ­veis
    â”œâ”€â”€ utils.js                 # FunÃ§Ãµes utilitÃ¡rias
    â”œâ”€â”€ conversationStore.js     # HistÃ³rico por chat (memÃ³ria + persistÃªncia em JSON)
    â”œâ”€â”€ ai.js                    # IntegraÃ§Ã£o com a IA (OpenAI-compatible)
    â””â”€â”€ whatsapp.js              # ConexÃ£o WhatsApp + regras + processamento de mensagens
```

## SoluÃ§Ã£o de problemas

### O QR Code nÃ£o aparece
- Verifique se o Node.js estÃ¡ instalado (`node -v`).
- Rode `npm install` novamente.
- Apague a pasta `.wwebjs_auth/` e tente de novo.

### "OPENAI_API_KEY nÃ£o definida"
- Crie o arquivo `.env` a partir do `.env.example`.
- Preencha `OPENAI_API_KEY`.

### O bot conecta, mas nÃ£o responde
- Confira o `LOG_LEVEL=debug` para ver o motivo (filtro, cooldown, prefixo etc.).
- Verifique se o nÃºmero estÃ¡ em `ALLOWED_NUMBERS` (ou deixe vazio).
- Verifique se `TRIGGER_PREFIX` estÃ¡ configurado e vocÃª estÃ¡ usando o prefixo.
- Se estiver testando no prÃ³prio chat, ative `RESPOND_TO_SELF=true` e use `TRIGGER_PREFIX`.

### Erro "Could not find Chrome" (Puppeteer)

Isso acontece quando o Chrome gerenciado pelo Puppeteer nÃ£o foi baixado corretamente.

**OpÃ§Ã£o A (recomendada, usa o Chrome jÃ¡ instalado no PC):**  
O projeto jÃ¡ tenta detectar automaticamente o Chrome/Edge do Windows. Se vocÃª tiver o Google Chrome instalado, basta rodar `npm start` novamente.  
Se quiser forÃ§ar um caminho, defina no `.env`:

```env
PUPPETEER_EXECUTABLE_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
```

**OpÃ§Ã£o B (baixar o Chrome do Puppeteer):**
```powershell
npx puppeteer browsers install chrome
```

Depois rode `npm start` novamente.

### Erro do Puppeteer/Chromium no Windows
- Reinstale dependÃªncias: `npm install`
- Se necessÃ¡rio, execute o terminal como administrador na primeira instalaÃ§Ã£o.
- Feche instÃ¢ncias antigas do Node/Chrome que possam estar presas.

### O bot responde "tive um problema para responder agora"
- Verifique sua chave de API, modelo e `OPENAI_BASE_URL`.
- Confirme se hÃ¡ crÃ©ditos/quota no provedor.
- Veja o erro detalhado no terminal.

### Fica em loop "WhatsApp desconectado LOGOUT" / erro EBUSY na pasta `.wwebjs_auth`
Isso geralmente acontece quando a sessÃ£o foi invalidada/deslogada e o Chrome ainda estÃ¡ segurando arquivos.

1. Pare o bot com `Ctrl + C`.
2. Se ainda estiver preso, feche processos `node`/`chrome` do bot no Gerenciador de Tarefas.
3. Apague a pasta `.wwebjs_auth`:
   ```powershell
   Remove-Item -Recurse -Force .wwebjs_auth
   ```
4. (Opcional, recomendado) configure no `.env`:
   ```env
   WA_PAIRING_NUMBER=55SEUNUMERO
   ```
5. Rode `npm start` novamente e conecte pelo cÃ³digo de pareamento.

## ObservaÃ§Ãµes importantes

- Este projeto usa `whatsapp-web.js` (automaÃ§Ã£o do WhatsApp Web). Ã‰ uma soluÃ§Ã£o prÃ¡tica, mas **nÃ£o Ã© a API oficial do WhatsApp Business**.
- Use com responsabilidade e respeite os Termos do WhatsApp. Evite spam, disparos em massa e uso abusivo.
- Para uso comercial em escala, considere a **WhatsApp Business Platform (API oficial da Meta)**.

## PrÃ³ximos passos (ideias)

- Painel web para configurar o agente
- Respostas com Ã¡udio/imagem (multimodal)
- IntegraÃ§Ã£o com base de conhecimento (RAG)
- Atendimento humano (handoff)
- Banco de dados (SQLite/Postgres) para histÃ³rico e mÃ©tricas
- MÃºltiplos atendentes/personas por nÃºmero

---

Feito para ser simples de rodar, fÃ¡cil de customizar e pronto para evoluir.
