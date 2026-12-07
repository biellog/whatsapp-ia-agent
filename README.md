# WhatsApp IA Agent

Agente de respostas automáticas para WhatsApp com IA + painel web/mobile.

## ✅ Melhor opção quando a pessoa NÃO tem computador (recomendado)

Use o modo **WhatsApp Cloud API (Meta) + Vercel**.

- Não precisa de QR Code
- Não precisa de computador ligado
- Não precisa instalar Node/Chrome
- Funciona 24h na Vercel (plano grátis, com limites)
- O celular é usado só para configurar

### Como funciona (sem PC)

1. **Deploy na Vercel** (grátis)
2. **Configurar a chave da IA** nas variáveis do projeto na Vercel (`OPENAI_API_KEY`)
3. **Criar/configurar WhatsApp Cloud API no Meta for Developers**
4. **Colar o webhook da Vercel no Meta**
5. Pronto: o bot responde automaticamente no WhatsApp

> O painel web mostra a URL do webhook e o status da configuração.

---

## Passo a passo (pelo celular)

### 1) Subir na Vercel (grátis)

1. Abra o projeto no GitHub: `https://github.com/biellog/whatsapp-ia-agent`
2. Na Vercel, clique em **Add New → Project** e importe esse repositório
3. Deploy (pode manter as configurações padrão)

Depois do deploy você terá uma URL tipo:
`https://seu-projeto.vercel.app`

Abra essa URL no celular: esse é o painel do bot.

### 2) Configurar variáveis na Vercel (Project → Settings → Environment Variables)

Adicione pelo menos:

- `OPENAI_API_KEY` = sua chave da OpenAI (ou provedor compatível)
- `OPENAI_MODEL` = `gpt-4o-mini` (ou outro)
- `BOT_NAME` = nome do assistente

Para conectar o WhatsApp sem computador (Cloud API), adicione também:

- `WHATSAPP_TOKEN` = token da WhatsApp Cloud API (Meta)
- `WHATSAPP_PHONE_NUMBER_ID` = ID do número de telefone no WhatsApp Cloud API
- `WHATSAPP_VERIFY_TOKEN` = uma senha/frase que você inventa (vai repetir no Meta)

Opcionais:

- `OPENAI_BASE_URL` (padrão: `https://api.openai.com/v1`)
- `SYSTEM_PROMPT` (personalidade do bot)
- `WHATSAPP_CLOUD_API_VERSION` (padrão: `v20.0`)
- `AI_TEMPERATURE` (padrão: `0.7`)
- `AI_MAX_TOKENS` (padrão: `500`)

Depois de salvar as variáveis, faça **Redeploy**.

### 3) Configurar o WhatsApp Cloud API (Meta)

No celular/PC (só configuração, sem deixar ligado):

1. Acesse https://developers.facebook.com/
2. Crie um app (tipo "Business") e adicione o produto **WhatsApp**
3. No painel do WhatsApp, copie:
   - **Temporary/Permanent access token** → `WHATSAPP_TOKEN`
   - **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID`
4. Em **Webhook/Configuração** do WhatsApp:
   - **Callback URL**: `https://SEU-PROJETO.vercel.app/api/whatsapp-webhook`
   - **Verify token**: o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
   - Clique em **Verify and Save**
5. Assine o campo de webhook **messages**

Pronto. Quando alguém mandar mensagem para o número configurado na Cloud API, a Vercel recebe o webhook e a IA responde.

### 4) Testar

- Abra o painel na Vercel e vá na aba **Testar IA** para confirmar que a IA responde
- Vá na aba **WhatsApp Bot** para ver o status e copiar a URL do webhook
- Envie uma mensagem para o número do WhatsApp Cloud API

---

## Modo alternativo (PC/VPS) — WhatsApp pessoal por QR/código

Esse modo usa `whatsapp-web.js` (WhatsApp Web). **Exige um computador/VPS ligado**.

### Requisitos
- Node.js 18+ (recomendado 20+)
- Um WhatsApp no celular

### Instalação local

```bash
npm install
cp .env.example .env
```

Edite o `.env` com sua chave (`OPENAI_API_KEY`) e rode:

```bash
npm start
```

Abra o painel: `http://localhost:3000`

### Conectar sem QR (código de pareamento)

No `.env`:

```env
WA_PAIRING_NUMBER=5511999999999
```

Inicie o bot e use o código no WhatsApp:
**Aparelhos conectados > Conectar um aparelho > Conectar com número de telefone**

Você também pode gerar o código pela tela do painel.

> Limitação importante: o modo WhatsApp Web **não roda na Vercel** e **não roda dentro do APK**. Ele precisa de um processo Node contínuo com Chromium.

---

## Painel / APK Android

O projeto inclui um painel web (`public/`) que também pode ser empacotado como APK (Capacitor).

### O que o app faz
- Testar a IA no chat (modo direto ou via servidor)
- Mostrar status do modo cloud (Vercel) e a URL do webhook
- Conectar WhatsApp Web por código (modo PC/VPS)
- Salvar configurações localmente no celular

### Gerar APK pelo GitHub Actions (recomendado)

O workflow já está em `.github/workflows/build-apk.yml`.

1. Faça push para o GitHub
2. Abra a aba **Actions**
3. Rode o workflow **Build Android APK**
4. Baixe o artifact `whatsapp-ia-agent-debug-apk`

### Gerar APK localmente (quem tiver Android SDK)

```bash
npm install
npm run apk:debug
```

APK gerado em:
`android/app/build/outputs/apk/debug/app-debug.apk`

---

## Deploy na Vercel (grátis, com limites)

Este projeto já inclui `vercel.json` e rotas serverless em `api/`:

- `GET /api/health`
- `GET /api/status`
- `POST /api/chat` (testar IA / chat do painel)
- `GET/POST /api/whatsapp-webhook` (webhook da WhatsApp Cloud API)

No plano Hobby (gratuito) a Vercel aplica limites de uso (funções/serverless, bandwidth etc.). Para uso pessoal/testes, normalmente é suficiente.

---

## Comandos no WhatsApp

- `/reset` — limpa o histórico da conversa
- `/ajuda` — mostra ajuda
- `/status` — mostra status básico

---

## Estrutura

```text
api/                    # Rotas serverless para Vercel (chat + webhook Cloud API)
public/                 # Painel web/mobile (Capacitor)
src/                    # Bot WhatsApp Web (modo PC/VPS)
android/                # Projeto Android (Capacitor)
.github/workflows/      # Build APK no GitHub Actions
```

## Observações importantes

- A **WhatsApp Cloud API (Meta)** é a forma recomendada para funcionar sem computador.
- O modo `whatsapp-web.js` (QR/código) depende de WhatsApp Web e pode ficar instável se o WhatsApp mudar algo.
- Não responda a si mesmo com o mesmo número em loops; use com responsabilidade.
- Para produção séria, considere persistência externa (Redis/DB) e validação de assinatura do webhook.
