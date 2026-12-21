# Vitrine

Marketplace interno de shopping: o cliente navega pelas lojas, monta pedidos ou reservas e escolhe **onde dentro do shopping** quer receber. As lojas gerenciam catálogo, estoque e status dos pedidos em tempo real. É um **PWA instalável** (pode ser “baixado” para a tela inicial do celular ou área de trabalho) e está pronto para ser hospedado em produção.

## Stack

- **Frontend:** React 18 + Vite + React Router (interface responsiva e PWA instalável com service worker)
- **Backend:** Node.js + Express + SQLite (`better-sqlite3`)
- **Autenticação:** JWT + bcrypt, com três perfis: cliente, loja (admin/staff) e administrador da plataforma
- **Validação:** Zod no backend
- **Pagamento online:** Mercado Pago (PIX e cartão), com modo simulação quando não há credenciais
- **Hospedagem:** Docker (multi-stage), Docker Compose, Render (`render.yaml`) e Fly.io (`fly.toml`)

## Requisitos

- Node.js 20 ou superior (para rodar localmente)
- Docker 24+ (opcional, para hospedar)
- Conta em um provedor de hospedagem (Render, Fly.io, Railway, VPS…) para publicar na internet

## Rodando localmente

```bash
npm install        # instala as dependências de server e web
npm run seed       # popula o banco com lojas, produtos, pontos de entrega e usuários
npm run dev        # API em :3001 e interface em :5173
```

Para usar a versão já compilada (uma porta só):

```bash
npm run build      # gera web/dist
npm start          # serve a API e o frontend em http://localhost:3001
```

Outros comandos úteis:

```bash
npm test           # smoke test end-to-end da API (precisa da API rodando)
npm run db:reset   # apaga o banco e recria os dados de demonstração
npm run package    # gera release/vitrine-<versão>.zip para distribuir/hospedar
```

## Contas de demonstração (ambiente local)

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Cliente | `cliente@vitrine.com` | `cliente123` |
| Loja (Burger Prime) | `burger@vitrine.com` | `loja123` |
| Administrador do shopping | `admin@vitrine.com` | `admin123` |

Na tela de login há botões que preenchem essas credenciais automaticamente. Em produção (`NODE_ENV=production`) essas contas **não** são criadas.

## Funcionalidades

### Cliente
- Cadastro público na tela de login (**Cliente**) e histórico de pedidos
- Catálogo de lojas com busca por nome/categoria e filtros
- Página da loja com produtos, estoque, tempo de preparo e categorias
- Carrinho por loja com quantidade e observações por item
- **Entrega interna** (escolha entre 5 pontos do shopping) ou **reserva na loja** com horário desejado
- Escolha da **forma de pagamento** aceita pela loja no checkout
- **Pagamento online com Mercado Pago**: ao escolher Pix, crédito ou débito, o pedido é criado e a cobrança é iniciada; o QR Code/código Pix aparece na tela, e o status é confirmado automaticamente pelo webhook
- Sem credenciais do Mercado Pago, o checkout usa **modo simulação** e a loja confirma o recebimento no painel — o app continua funcionando
- Acompanhamento do pedido com linha do tempo, status do pagamento e atualização automática
- Botão **“Baixar app”** no cabeçalho para instalar o Vitrine como aplicativo (PWA)

### Loja / funcionário
- **Auto-cadastro de lojista** na tela de login (aba **Lojista**): em um único formulário cria a loja, o administrador da loja e já habilita as formas de pagamento ativas; o lojista entra direto no painel
- Página **Minha loja** (`/admin/loja`): edita nome, categoria, descrição, piso, unidade, emoji, cor e envia a **foto de capa** com prévia da vitrine
- Painel com pedidos pendentes, operação em andamento e faturamento
- Aceitar pedido → iniciar preparo → marcar pronto → sair para entrega → entregue (ou reserva retirada)
- Cancelamento com devolução automática de estoque e reembolso quando o pagamento já foi confirmado
- CRUD de produtos (preço, estoque, categoria, tempo de preparo, ativação) com **upload de foto**
- Atalhos com ícone **“Cadastrar produtos”** no painel (Ações rápidas), na página da loja e nos cards de Lojas — abrem `/admin/produtos?storeId=...` já com a loja selecionada
- Configuração das **formas de pagamento aceitas** e confirmação do pagamento dos pedidos
- Cada loja gerencia apenas seus próprios produtos, pedidos e pagamentos

### Administração da plataforma
- **Lojas:** cadastro de lojas com unidade, piso, cor, emoji e foto; ativação/desativação e exclusão (lojas com pedidos não podem ser excluídas, apenas desativadas)
- **Administradores:** cadastro de administrador da plataforma, administradores de loja e funcionários
- **Público:** cadastro de clientes (o cliente também pode se registrar sozinho na tela de login)
- **Pagamentos:** cadastro de formas de pagamento (Pix, crédito, débito, dinheiro, vale-presente, outros) e habilitação por loja

### Regras de negócio
- O total é sempre recalculado pelo servidor a partir dos produtos cadastrados
- Itens de um pedido devem pertencer à mesma loja
- Estoque é decrementado na criação e restaurado no cancelamento
- O pedido só pode usar uma forma de pagamento ativa e aceita pela loja
- Status do pagamento: pendente → pago → reembolsado/falhou (no cancelamento ou webhook)
- Pagamentos online usam `X-Idempotency-Key` e o webhook sempre consulta a API do Mercado Pago antes de atualizar o pedido
- Transições de status são validadas no backend
- Permissões por loja: um admin de loja só acessa seus próprios pedidos/produtos

## App instalável (PWA)

O Vitrine inclui `manifest.webmanifest`, ícones (192, 512 e maskable), `apple-touch-icon`, service worker (`/sw.js`) e o botão **Baixar app** no cabeçalho:

- **Android (Chrome):** menu ⋮ → “Instalar app” (ou o botão “Baixar app”, que abre o prompt nativo quando disponível)
- **iPhone / iPad (Safari):** Compartilhar → “Adicionar à Tela de Início”
- **Computador (Chrome/Edge):** ícone de instalação na barra de endereço → “Instalar”

O app instalado abre em tela cheia, guarda o shell em cache e exibe imagens já visitadas mesmo com internet instável. O service worker só é registrado no build de produção (`npm run build` / `npm start`), e a instalação via prompt nativo exige **HTTPS** (ou `localhost`).

## Hospedagem (produção)

O ambiente de produção usa um único container que serve a API e o frontend compilado na porta `3001`, com banco SQLite e uploads em um **volume persistente** (`DATA_DIR=/data`). Em produção o servidor ativa HSTS, CSP, `trust proxy`, CORS restrito à mesma origem e valida `JWT_SECRET`.

### Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `NODE_ENV` | sim | `production` ao hospedar |
| `JWT_SECRET` | sim | Chave forte com 16+ caracteres (`openssl rand -hex 32`) |
| `DATA_DIR` | recomendado | Pasta persistente para `vitrine.db` e uploads (use `/data` em containers) |
| `PORT` | não | Porta HTTP (padrão `3001`; o provedor costuma definir) |
| `PUBLIC_URL` | recomendado | URL pública HTTPS, ex.: `https://vitrine.seudominio.com` (no Render é detectada automaticamente via `RENDER_EXTERNAL_URL`; use ao hospedar em Docker/VPS ou com domínio próprio) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | recomendado | Administrador da plataforma criado no primeiro boot quando não há usuários |
| `SEED_DEMO` | não | `false` em produção (padrão quando `NODE_ENV=production`); `true` só para catálogo de demonstração |
| `CORS_ORIGIN` | não | Origens extras separadas por vírgula; vazio = apenas a mesma origem |
| `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`, `MP_NOTIFICATION_URL` | não | Credenciais do Mercado Pago; sem elas o app roda em simulação |

> **Primeiro acesso em produção:** com `NODE_ENV=production` e sem `SEED_DEMO=true`, o banco nasce com os pontos de entrega, formas de pagamento e um único administrador da plataforma. Se `ADMIN_PASSWORD` não for informado, uma senha aleatória é gerada e mostrada **uma vez** no log do servidor. Guarde-a e troque depois.

### Opção 1 — Docker Compose (VPS, fácil de portar)

```bash
cp .env.example .env     # edite JWT_SECRET, PUBLIC_URL, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up -d --build
curl http://localhost:3001/api/health
```

Os dados ficam no volume `vitrine_data`. Para publicar com domínio e HTTPS, coloque um proxy reverso (Caddy, Nginx ou Traefik) na frente da porta 3001 — o Caddy emite e renova o certificado automaticamente:

```caddyfile
vitrine.seudominio.com {
    reverse_proxy 127.0.0.1:3001
}
```

Depois ajuste `PUBLIC_URL=https://vitrine.seudominio.com` e `MP_NOTIFICATION_URL=https://vitrine.seudominio.com/api/webhooks/mercadopago` no `.env` e rode `docker compose up -d`.

### Opção 2 — Render (Blueprint)

1. Suba o projeto para um repositório no GitHub/GitLab (o `.gitignore` já exclui `node_modules`, banco local, uploads de usuários e `.env`).
2. No painel do [Render](https://render.com), escolha **New → Blueprint** e selecione o repositório (ou abra `https://render.com/deploy?repo=https://github.com/SEU-USUARIO/Vitrini`). O `render.yaml` incluído usa o **plano grátis** (demonstração), sem disco persistente.
3. Preencha as duas variáveis solicitadas: `ADMIN_EMAIL` e `ADMIN_PASSWORD` (credenciais do administrador da plataforma). `JWT_SECRET` é gerado automaticamente, a URL pública é detectada pelo Render (`RENDER_EXTERNAL_URL`) e o Mercado Pago pode ser configurado depois em Environment (sem chaves, o app roda em simulação).
4. Aguarde o deploy e acesse `/api/health` para confirmar `{"ok":true,...}`.

> **Plano grátis (demonstração):** o serviço dorme após ~15 minutos sem acesso (a primeira visita seguinte demora ~1 min para acordar) e, sem disco persistente, o banco SQLite e as fotos enviadas voltam ao estado inicial quando o serviço dorme ou é reimplantado. Para a demonstração continuar atraente, o blueprint liga `SEED_DEMO=true`: a cada boot o catálogo de lojas/produtos do seed e as contas demo (`cliente@vitrine.com` / `cliente123`, `burger@vitrine.com` / `loja123`, `admin@vitrine.com` / `admin123`) são recriados, além do administrador definido em `ADMIN_EMAIL`/`ADMIN_PASSWORD`. Tudo que for cadastrado por clientes e lojistas some quando o serviço reinicia.
>
> **Para produção com dados permanentes no Render:** troque `plan: free` por `plan: starter`, descomente o bloco `disk` (`vitrine-data`, `/data`, 1 GB) e troque `SEED_DEMO` para `"false"`. O disco persistente exige plano pago.

### Opção 3 — Fly.io

```bash
fly launch --no-deploy            # usa o fly.toml incluído; ajuste o nome do app se necessário
fly volumes create vitrine_data --region gru --size 1
fly secrets set JWT_SECRET="$(openssl rand -hex 32)" ADMIN_EMAIL=voce@dominio.com ADMIN_PASSWORD='senha-forte' PUBLIC_URL=https://SEU-APP.fly.dev
fly deploy
fly logs                          # se ADMIN_PASSWORD não foi definido, a senha inicial aparece aqui
```

### Opção 4 — Outros provedores (Railway, VPS com Node, etc.)

- **Railway / qualquer PaaS com Dockerfile:** aponte para o repositório, adicione um volume montado em `/data` e defina as variáveis da tabela acima (`NODE_ENV=production`, `DATA_DIR=/data`, `JWT_SECRET`, `PUBLIC_URL`, administrador).
- **VPS com Node.js 20:** descompacte o pacote (`npm run package`) ou clone o repositório, rode `npm ci`, `npm run build`, copie `.env.example` para `.env` com `NODE_ENV=production` e use um gerenciador de processos (systemd, pm2) com `npm start`, atrás de um proxy HTTPS.

### Backup e atualização

- **Backup:** copie `${DATA_DIR}/vitrine.db` (de preferência após `sqlite3 vitrine.db ".backup backup.db"` ou com o servidor parado) e a pasta `${DATA_DIR}/uploads`. No Docker: `docker compose cp vitrine:/data ./backup`.
- **Atualização:** `git pull` (ou novo pacote) e `docker compose up -d --build` / `fly deploy` / novo deploy no Render. O banco e as fotos permanecem no volume.
- **Mercado Pago em produção:** use o access token `APP_USR-`, cadastre o webhook `https://seu-dominio/api/webhooks/mercadopago` e o segredo de assinatura. Confirme em `GET /api/health` que `payments.mode` é `mercadopago`.
- **Múltiplas instâncias:** o SQLite atende bem a uma instância; para escalar horizontalmente, migre o banco para Postgres/MySQL e os uploads para um storage de objetos.

## Baixar e distribuir o projeto

```bash
npm run build      # garante o frontend compilado
npm run package    # gera release/vitrine-1.0.0.zip
```

O `.zip` contém código-fonte, build do frontend, fotos do seed, Dockerfile, `docker-compose.yml`, `render.yaml`, `fly.toml` e documentação — sem `node_modules`, banco local, uploads de usuários ou `.env`. Em outro servidor:

```bash
unzip vitrine-1.0.0.zip -d vitrine && cd vitrine
npm ci
cp .env.example .env    # edite as variáveis
npm start               # http://localhost:3001
```

Para os **usuários finais**, o download é o próprio app instalável (PWA): botão **Baixar app** no site publicado ou “Instalar app”/“Adicionar à Tela de Início” no navegador.

## Estrutura

```
mallnow/  (nome da pasta local; o produto é Vitrine)
├── Dockerfile / docker-entrypoint.sh / docker-compose.yml
├── render.yaml / fly.toml          # receitas de hospedagem
├── scripts/package.mjs             # gera o .zip de distribuição
├── server/
│   ├── src/
│   │   ├── env.js            # carrega .env antes dos demais módulos
│   │   ├── storage.js        # DATA_DIR, banco e uploads persistentes
│   │   ├── app.js            # Express, segurança, rotas e build do front
│   │   ├── index.js          # seed, servidor e encerramento gracioso
│   │   ├── db.js             # schema SQLite
│   │   ├── seed.js           # demo (local) ou administrador inicial (produção)
│   │   ├── auth.js           # JWT, papéis e permissões
│   │   ├── rateLimit.js      # limite de tentativas em login/cadastro
│   │   ├── payments/mpClient.js # Mercado Pago + validação de assinatura
│   │   └── routes/           # auth, catálogo, pedidos, checkout e pagamentos
│   ├── data/
│   │   ├── vitrine.db        # banco local (gerado)
│   │   └── uploads/          # fotos de lojas e produtos (seed + enviadas)
│   └── tests/smoke.js        # teste end-to-end da API
└── web/
    ├── public/               # manifest, service worker, ícones e robots.txt
    └── src/
        ├── api.js            # cliente HTTP + helpers
        ├── context/          # auth, carrinho e notificações
        ├── components/       # layout, UI e botão de instalação (PWA)
        ├── pages/            # cliente e área administrativa (inclui Minha loja)
        └── styles.css        # design system responsivo
```

## Principais endpoints

| Método | Rota | Descrição |
| --- | --- | --- |
| GET | `/api/health` | Status da API e modo de pagamento |
| POST | `/api/auth/register` | Cadastro de cliente |
| POST | `/api/auth/register-store` | Auto-cadastro de lojista (cria loja + administrador) |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Usuário autenticado |
| GET | `/api/stores` | Lojas ativas |
| GET | `/api/stores/:id` | Loja + produtos |
| POST | `/api/stores` | Criar loja (admin da plataforma) |
| PATCH | `/api/stores/:id` | Editar loja (admin da plataforma ou da própria loja) |
| DELETE | `/api/stores/:id` | Remover loja sem pedidos (admin da plataforma) |
| GET/POST/PATCH/DELETE | `/api/products` | Catálogo da loja (com `image_url`) |
| POST | `/api/uploads` | Upload de foto (JPG/PNG/WEBP/GIF, até 5 MB) |
| GET | `/api/delivery-points` | Pontos de entrega |
| GET/POST/PATCH/DELETE | `/api/payment-methods` | Formas de pagamento (`?storeId=` filtra as aceitas pela loja) |
| PUT | `/api/stores/:id/payment-methods` | Formas aceitas por uma loja |
| POST | `/api/orders` | Criar pedido/reserva (com `paymentMethodId`) |
| GET | `/api/orders/my` | Pedidos do cliente |
| GET | `/api/orders/store` | Pedidos da loja |
| PATCH | `/api/orders/:id/status` | Avançar status |
| PATCH | `/api/orders/:id/payment` | Confirmar/reembolsar pagamento |
| GET | `/api/payments/config` | Modo de pagamento ativo (Mercado Pago ou simulação) |
| POST | `/api/orders/:id/pay` | Iniciar cobrança online do pedido |
| GET | `/api/orders/:id/payment` | Consultar cobrança online |
| POST | `/api/orders/:id/payment/confirm` | Confirmar pagamento simulado (loja) |
| POST | `/api/webhooks/mercadopago` | Notificação automática do Mercado Pago |
| POST | `/api/orders/:id/cancel` | Cancelar pedido (com reembolso online quando aplicável) |
| GET/POST/DELETE | `/api/users` | Administradores, funcionários e clientes (`?role=customer` filtra o público) |

## Pagamento online (Mercado Pago)

1. Copie `.env.example` para `.env` na raiz.
2. No [painel de integrações do Mercado Pago](https://www.mercadopago.com.br/developers/panel/app), crie uma aplicação de teste e copie o **access token** (começa com `TEST-`) para `MP_ACCESS_TOKEN`.
3. Copie também a **chave pública** (publishable key) da mesma aplicação para `MP_PUBLIC_KEY` — ela é usada no navegador para tokenizar cartões de crédito/débito.
4. Para validar a origem dos webhooks, gere um segredo em **Webhooks → Configuração → Assinatura** e preencha `MP_WEBHOOK_SECRET`.
5. Em produção, defina `PUBLIC_URL` e `MP_NOTIFICATION_URL` com seu domínio HTTPS, por exemplo `https://vitrine.com/api/webhooks/mercadopago`, e cadastre essa URL no painel do Mercado Pago.
6. Reinicie a API. Confira em `GET /api/health` se `payments.mode` mudou para `mercadopago`.

Sem `MP_ACCESS_TOKEN` (vazio, como no `.env.example`), o app continua funcional em **simulação**: o checkout cria a cobrança e a loja confirma o pagamento em **Pedidos da loja → Confirmar pagamento**. Isso permite testar todo o fluxo sem chaves reais.

> Nos pedidos a pagamento na loja (dinheiro e vale-presente) nada muda. Pix, crédito e débito usam cobrança online quando o Mercado Pago está configurado. Para cartão, o checkout carrega o SDK JS do Mercado Pago, tokeniza os dados no navegador e envia `cardToken`, `paymentMethodId`, `installments` e `issuerId` para a API — os dados sensíveis do cartão nunca passam pelo servidor do Vitrine.

## Segurança

- Senhas com hash bcrypt; tokens JWT com expiração de 7 dias e segredo obrigatório em produção.
- Rate limit em login e cadastro (por IP) para dificultar ataques de força bruta.
- Cabeçalhos de segurança em produção: HSTS, CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy`.
- Uploads restritos a imagens JPG/PNG/WEBP/GIF de até 5 MB e `image_url` restrita a arquivos enviados (`/uploads/...`).
- Validação de permissões por loja em todas as rotas administrativas; o admin da plataforma é o único que cria lojas/usuários e remove lojas.
- O campo `scheduled_for` já aceita data/hora ISO para reservas. Notificações push/WhatsApp podem ser integradas conforme a necessidade.
