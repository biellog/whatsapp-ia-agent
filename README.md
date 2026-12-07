# WhatsApp IA Agent

Agente de respostas automáticas para WhatsApp com IA + painel web/mobile.

## Link pronto (use no celular)

**Painel / app web:** https://whatsapp-ia-agent-alpha.vercel.app

Abra esse link no celular. Ele já está no ar na Vercel (plano grátis, com limites).

---

## Melhor opção para quem NÃO tem computador (recomendado)

Use o modo **WhatsApp Cloud API (Meta) + Vercel**.

- Não precisa de QR Code
- Não precisa de computador ligado
- Não precisa instalar Node/Chrome
- Funciona 24h na Vercel (plano grátis, com limites)
- Dá para configurar pelo celular

### O que você precisa configurar (uma vez)

1. **Chave da IA** na Vercel (`OPENAI_API_KEY`)
2. **WhatsApp Cloud API** no Meta for Developers (token + número)
3. **Webhook** da Vercel colado no Meta

Depois disso, as mensagens que chegarem no número do WhatsApp Cloud API são respondidas automaticamente pela IA.

---

## Passo a passo pelo celular (sem computador)

### 1) Abrir o painel

Abra: **https://whatsapp-ia-agent-alpha.vercel.app**

- Aba **Testar IA**: testa o chat com IA.
- Aba **WhatsApp Bot**: mostra o status e a URL do webhook.

### 2) Colocar a chave da IA na Vercel

No navegador do celular:

1. Entre na Vercel: https://vercel.com
2. Abra o projeto **whatsapp-ia-agent**
3. Vá em **Settings → Environment Variables**
4. Adicione:
   - `OPENAI_API_KEY` = sua chave da OpenAI (ou provedor compatível)
   - `OPENAI_MODEL` = `gpt-4o-mini` (opcional)
   - `BOT_NAME` = nome do assistente (opcional)
5. Salve e faça **Redeploy**

> Isso já permite testar a IA no painel.

### 3) Configurar o WhatsApp Cloud API (Meta) — sem QR

No navegador do celular (ou PC, só para configurar; não precisa ficar ligado):

1. Acesse https://developers.facebook.com/
2. Crie um app (tipo **Business**) e adicione o produto **WhatsApp**
3. No painel do WhatsApp, copie:
   - **Token de acesso** (temporário para teste / permanente para produção) → vai virar `WHATSAPP_TOKEN`
   - **Phone number ID** → vai virar `WHATSAPP_PHONE_NUMBER_ID`
4. Escolha uma frase/senha sua para verificação → `WHATSAPP_VERIFY_TOKEN`

### 4) Colocar as variáveis do WhatsApp na Vercel

Na Vercel (Settings → Environment Variables), adicione:

- `WHATSAPP_TOKEN` = token do Meta
- `WHATSAPP_PHONE_NUMBER_ID` = Phone Number ID
- `WHATSAPP_VERIFY_TOKEN` = a senha/frase que você inventou
- `WHATSAPP_CLOUD_API_VERSION` = `v20.0` (opcional)

Depois faça **Redeploy**.

### 5) Conectar o webhook no Meta

No Meta for Developers (WhatsApp → Configuração/Webhook):

- **Callback URL:** `https://whatsapp-ia-agent-alpha.vercel.app/api/whatsapp-webhook`
- **Verify token:** o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
- Clique em **Verify and Save**
- Assine o campo **messages**

Pronto: o bot responde automaticamente no WhatsApp.

### 6) Testar

- No painel (aba **WhatsApp Bot**), confirme que o modo Cloud API aparece como configurado
- Na aba **Testar IA**, envie uma mensagem
- Envie uma mensagem para o número configurado no WhatsApp Cloud API

---

## Importante (limitação real)

- **Sem computador** = use **WhatsApp Cloud API (Meta)** + Vercel (este modo).
- O modo **WhatsApp Web / QR / código de pareamento** (`whatsapp-web.js`) só funciona em um **PC/VPS ligado** com Node + Chromium. Esse modo **não roda na Vercel** e **não roda dentro do APK**.
- O APK é o **painel** (acesso rápido/configuração/teste). A resposta automática no WhatsApp sem PC depende da Cloud API.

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

---

## APK Android (opcional)

O projeto inclui um painel web (`public/`) que também pode ser empacotado como APK (Capacitor).

### O que o app faz
- Testar a IA no chat (modo direto ou via servidor)
- Mostrar status do modo cloud (Vercel) e a URL do webhook
- Conectar WhatsApp Web por código (modo PC/VPS)
- Por padrão, o APK já aponta para: `https://whatsapp-ia-agent-alpha.vercel.app`

### Gerar APK pelo GitHub Actions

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

Este projeto já inclui `vercel.json` e rotas serverless em `api/`.

Rotas:
- `GET /api/health`
- `GET /api/state` (tamb?m: `/api/status`)
- `POST /api/chat` (testar IA / chat do painel)
- `GET/POST /api/whatsapp-webhook` (webhook da WhatsApp Cloud API)

No plano Hobby (gratuito) a Vercel aplica limites de uso (funções/serverless, bandwidth etc.). Para uso pessoal/testes, normalmente é suficiente.

### Variáveis de ambiente (Vercel)

```env
# IA
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1
BOT_NAME=Assistente
SYSTEM_PROMPT=...

# WhatsApp Cloud API (modo sem computador)
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=uma_senha_que_voce_inventa
WHATSAPP_CLOUD_API_VERSION=v20.0
```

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

## Observações

- A **WhatsApp Cloud API (Meta)** é a forma recomendada para funcionar sem computador.
- O modo `whatsapp-web.js` (QR/código) depende de WhatsApp Web e pode ficar instável se o WhatsApp mudar algo.
- Para produção séria, considere persistência externa (Redis/DB) e validação de assinatura do webhook.
- O número oficial/teste do WhatsApp Cloud API é configurado no Meta (não é o mesmo que "conectar seu WhatsApp pessoal por QR").
