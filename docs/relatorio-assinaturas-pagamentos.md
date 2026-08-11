# Relatório do Sistema de Assinaturas e Pagamentos

**Data:** 2026-08-09
**Status:** ~60% funcional — estrutura montada, bugs críticos pendentes

---

## 1. Qual Gateway de Pagamento?

**O gateway implementado é o Stripe.** Porém, o projeto tem uma situação confusa de "dupla personalidade":

| | Stripe | Mercado Pago |
|---|---|---|
| **SDK instalado** | ✅ `stripe` na API | ✅ `mercadopago` na API |
| **Código implementado** | ✅ `stripe.service.ts` (126 linhas) | ❌ **Zero imports no código-fonte** |
| **Campos no banco** | ✅ `stripeSubscriptionId`, `stripeCustomerId`, `stripePriceId`, etc. | ✅ `mercadoPagoSubscriptionId`, `mercadoPagoPlanId`, etc. |
| **Variáveis de ambiente** | ✅ `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | ✅ `MERCADO_PAGO_ACCESS_TOKEN`, etc. |
| **Webhook handler** | ✅ `POST /payments/webhook` | ❌ Não existe |
| **Documentação** | ❌ Não mencionado | ✅ README e briefing citam Mercado Pago |

**Conclusão:** Mercado Pago está só no papel — schema, dependências, docs e variáveis, mas **zero código funcional**. O Stripe é o que realmente roda. Há um cenário de "divida técnica por decisão adiada": o projeto foi especificado com Mercado Pago, iniciaram o schema e as env vars para ele, mas a implementação real foi feita com Stripe.

---

## 2. Como Funciona o Fluxo de Assinatura

```
┌──────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│  Cliente  │    │   Next.js    │    │  NestJS API  │    │    Stripe     │
│  (Browser)│    │   (Web)      │    │  (Backend)   │    │   (Gateway)   │
└─────┬─────┘    └──────┬───────┘    └──────┬───────┘    └──────┬───────┘
      │                 │                   │                   │
      │ 1. Escolhe plano│                   │                   │
      │────────────────>│                   │                   │
      │                 │                   │                   │
      │                 │ 2. POST /payments/│                   │
      │                 │    create-checkout│                   │
      │                 │──────────────────>│                   │
      │                 │                   │                   │
      │                 │                   │ 3. stripe.checkout│
      │                 │                   │   .sessions.create│
      │                 │                   │──────────────────>│
      │                 │                   │                   │
      │                 │                   │ 4. Session URL    │
      │                 │                   │<──────────────────│
      │                 │                   │                   │
      │                 │ 5. { url }        │                   │
      │ 6. Redireciona  │<──────────────────│                   │
      │    p/ Stripe    │                   │                   │
      │<────────────────│                   │                   │
      │                 │                   │                   │
      │ 7. Pagamento no Stripe (cartão/PIX) │                   │
      │─────────────────────────────────────────────────────────>│
      │                 │                   │                   │
      │                 │                   │ 8. Webhook         │
      │                 │                   │   checkout.session │
      │                 │                   │   .completed       │
      │                 │                   │<──────────────────│
      │                 │                   │                   │
      │                 │                   │ 9. Cria Subscription│
      │                 │                   │    Atualiza Company │
      │                 │                   │    Gera Invoice     │
      │                 │                   │    Payment=APPROVED │
      │                 │                   │                   │
      │ 10. Redireciona p/ subscriptions?checkout=success        │
      │<─────────────────────────────────────────────────────────│
```

### Detalhamento das etapas:

1. **Escolha do plano** (`/subscriptions/plans`) — Grid de planos (Free R$0, Starter R$97/mês, Profissional R$247/mês, Enterprise R$597/mês). Alternância mensal/anual com -20%.

2. **Checkout** (`/subscriptions/checkout`) — Resumo do pedido, campo de cupom, botão "Finalizar Assinatura".

3. **Criação da sessão Stripe** (`payments.service.ts:44`) — Valida plano e cupom, calcula preço final, chama `stripeService.createCheckoutSession()`.

4. **Stripe Service** (`stripe.service.ts:20`) — Cria `stripe.checkout.sessions.create()` com:
   - Modo `subscription`
   - Preço em centavos (BRL)
   - Trial de 7-14 dias conforme o plano
   - Metadados: `companyId`, `planSlug`, `billingCycle`
   - URL de sucesso/cancelamento

5. **Registro do pagamento** — Cria registro `Payment` com status `PENDING` e `stripeSessionId`.

6. **Redirecionamento** — Usuário vai para a página hospedada do Stripe.

7. **Webhook** (`payments.controller.ts:52`) — Endpoint público `POST /api/v1/payments/webhook`. Verifica assinatura `stripe-signature` com `rawBody`.

8. **Processamento** (`payments.service.ts:97-193`) — 4 eventos tratados:
   - `checkout.session.completed` → cria `Subscription`, atualiza `Company`, gera `Invoice`
   - `invoice.paid` → marca subscription como `ACTIVE`
   - `customer.subscription.updated` → sincroniza status/periodo
   - `customer.subscription.deleted` → marca `CANCELLED`

---

## 3. Modelos do Banco (Prisma)

### Enums

```prisma
enum PaymentMethod     { PIX, CREDIT_CARD, BOLETO, CASH, TRANSFER, OTHER }
enum SubscriptionStatus { TRIALING, ACTIVE, PAST_DUE, CANCELLED, EXPIRED }
enum SubscriptionPlan   { FREE, STARTER, PROFESSIONAL, ENTERPRISE }
enum BillingCycle       { MONTHLY, YEARLY }
enum PaymentStatus      { PENDING, APPROVED, AUTHORIZED, IN_PROCESS, IN_MEDIATION, REJECTED, CANCELLED, REFUNDED, CHARGED_BACK }
enum CouponType         { PERCENTAGE, FIXED }
```

### `Plan` — 4 planos seedados

| Plano | slug | Mensal | Anual | Trial | maxUsers | maxClients | maxStorage |
|---|---|---|---|---|---|---|---|
| Free | free | R$0 | R$0 | 0 dias | 1 | 10 | 0.1 GB |
| Starter | starter | R$97 | R$77 | 7 dias | 5 | 100 | 5 GB |
| Profissional | professional | R$247 | R$197 | 7 dias | 20 | 1000 | 25 GB |
| Enterprise | enterprise | R$597 | R$477 | 14 dias | ∞ | ∞ | 100 GB |

> ⚠️ **Todos os `stripePriceId` e `stripeProductId` estão `null`** — o seed comenta "configure in Stripe Dashboard". É necessário criar os Products e Prices no Stripe e preencher esses campos.

**Campos relevantes:**
- `monthlyPrice`, `yearlyPrice` — Float
- `features` — Json com flags: users, clients, checklists, inspections, storage, reports, signature, photos, offline, recipes, labeling, financial, crm, contracts, training, api, whiteLabel, support
- `trialDays` — Int, default 7
- `mercadoPagoPlanId` — String? (não usado)
- `stripePriceId`, `stripeProductId` — String? (não preenchidos)

### `Subscription` — Assinatura por empresa (`@@unique([companyId])`)

**Campos principais:**
- `companyId`, `planId` — FK
- `status` — SubscriptionStatus, default TRIALING
- `billingCycle` — MONTHLY | YEARLY
- `currentPeriodStart`, `currentPeriodEnd` — DateTime
- `trialEndsAt` — DateTime?
- `cancelAtPeriodEnd` — Boolean
- `cancelledAt`, `cancellationReason` — opcionais
- `mercadoPagoSubscriptionId`, `mercadoPagoPreapprovalId`, `mercadoPagoCardToken` — String? (não usados)
- `stripeSubscriptionId`, `stripeCustomerId` — String? (preenchidos pelo webhook)
- `couponId` — FK para Coupon

### `Payment` — Histórico de pagamentos

- Status: `PENDING → APPROVED` (fluxo normal)
- Método: `CREDIT_CARD | PIX | BOLETO | ...`
- `stripeSessionId`, `stripePaymentIntentId`
- `mercadoPagoPaymentId`, `mercadoPagoOrderId`
- `paymentDetails` — Json com planId, planName, billingCycle, couponCode

### `Invoice` — Faturas

- `number` — `INV-YYYY-NNNNN` (único)
- `amount`, `taxAmount` (5%), `discountAmount`
- `status` — default "pending"
- `pdfUrl`, `xmlUrl` — **nunca preenchidos (PDF não implementado)**
- `dueDate`, `paidAt`

### `Coupon` — Cupons de desconto

- `code` — único
- `type` — PERCENTAGE | FIXED
- `value` — Float
- `maxUses`, `currentUses`
- `validFrom`, `validUntil`, `isActive`
- ⚠️ **Não tem campo `stripeCouponId`** — mas o código tenta usar `coupon.stripeCouponId` (bug #1)

---

## 4. Endpoints da API

### Subscriptions (`/api/v1/subscriptions`)

```
GET    /plans                 🔓 Público        — Lista planos ativos e públicos
GET    /plans/:id             🔓 Público        — Detalhe do plano por ID
POST   /validate-coupon       🔓 Público        — Validar cupom de desconto
GET    /current               🔒 Autenticado    — Assinatura atual da empresa
POST   /                      🔒 Autenticado    — Criar assinatura (não usado pelo fluxo Stripe)
POST   /cancel                🔒 Autenticado    — Cancelar assinatura (⚠️ só local, não cancela no Stripe)
POST   /reactivate            🔒 Autenticado    — Reativar assinatura (⚠️ só local)
PATCH  /upgrade               🔒 Autenticado    — Upgrade de plano (⚠️ só local, não atualiza Stripe)
GET    /invoices              🔒 Autenticado    — Listar faturas da empresa
GET    /invoices/:id          🔒 Autenticado    — Detalhe de uma fatura
```

### Payments (`/api/v1/payments`)

```
GET    /methods               🔓 Público        — Métodos de pagamento (hardcoded)
POST   /create-checkout       🔒 Autenticado    — Criar sessão de checkout Stripe
POST   /create-preference     🔒 Autenticado    — Alias de compatibilidade (mesmo handler)
GET    /status/:paymentId     🔒 Autenticado    — Consultar status de pagamento
GET    /history               🔒 Autenticado    — Histórico de pagamentos (paginado)
POST   /webhook               🔓 Público        — Webhook Stripe (raw body, verificação de assinatura)
```

### Admin (`/api/v1/admin`)

```
GET    /subscriptions         🔒 Admin          — Lista todas as assinaturas (paginado, filtro por status)
GET    /payments              🔒 Admin          — Lista todos os pagamentos (paginado)
```

---

## 5. O Que Já Funciona ✅

| # | Funcionalidade | Detalhe |
|---|---|---|
| 1 | **Checkout Stripe** | Criação de sessão e redirecionamento para página hospedada do Stripe |
| 2 | **Webhook** | Recebimento e verificação de assinatura via `stripe-signature` |
| 3 | **Criação de Subscription** | Via webhook `checkout.session.completed` |
| 4 | **Sincronização de status** | Webhook `customer.subscription.updated` → atualiza período e status |
| 5 | **Cancelamento via Stripe** | Webhook `customer.subscription.deleted` → marca CANCELLED |
| 6 | **Listagem de planos** | Endpoints públicos `GET /subscriptions/plans` e `/plans/:id` |
| 7 | **Grid de preços no frontend** | Página `/subscriptions/plans` com toggle mensal/anual |
| 8 | **Página de checkout** | Resumo do pedido com cupom e redirecionamento |
| 9 | **Dashboard de assinatura** | Página `/subscriptions` com status, período, features e ações |
| 10 | **Histórico de pagamentos** | Admin e cliente |
| 11 | **Admin subscriptions** | Listagem paginada com filtro por status |
| 12 | **Validação de cupom** | Endpoint `POST /subscriptions/validate-coupon` |
| 13 | **Cancel/Reactivate local** | Endpoints funcionam (mas não propagam para Stripe — ver bugs) |
| 14 | **Geração de Invoice** | Cria registro no banco com número sequencial e 5% de imposto |
| 15 | **Raw body para webhook** | `NestFactory.create(AppModule, { rawBody: true })` em `main.ts` |
| 16 | **Métodos de pagamento** | Lista hardcoded: Cartão, PIX, Boleto |

---

## 6. O Que NÃO Funciona / Bugs 🐛

### 🔴 Bugs Críticos

| # | Bug | Impacto | Local |
|---|---|---|---|
| 1 | **Cupom sempre `undefined` no Stripe** — `coupon.stripeCouponId` não existe no schema do Prisma. O campo `stripeCouponId` nunca foi adicionado ao modelo `Coupon`. | Cupons nunca aplicam desconto no Stripe; o desconto é calculado no preço local mas o Stripe cobra o valor cheio. | `payments.service.ts:91` |
| 2 | **Checkout lê `data.discount` mas API retorna `discountAmount`** — O frontend faz `data.discount` mas o backend retorna `{ discountAmount }`. | Desconto sempre aparece como 0 na UI do checkout, mesmo quando o cupom é válido. | `checkout/page.tsx:53` vs `subscriptions.service.ts:157` |
| 3 | **Cancel local não cancela no Stripe** — `SubscriptionsService.cancelSubscription` só muda flags no banco (`cancelAtPeriodEnd: true`). `StripeService.cancelSubscription()` existe mas nunca é chamado. | Cliente continua sendo cobrado após cancelar no app. | `subscriptions.service.ts:82-93` |
| 4 | **"Alterar Plano" passa slug em vez de ID** — Link monta `?plan=${plan.slug}` mas checkout chama `getPlanById(planId)` que busca por UUID. | Navegação quebra com 404 ao clicar em "Alterar Plano" no dashboard de assinatura. | `subscriptions/page.tsx` |
| 5 | **Admin payments mostra status sem estilo** — `STATUS_LABELS` usa chaves `PAID/FAILED` mas o enum do Prisma é `APPROVED/REJECTED`. | Status de pagamentos aprovados (`APPROVED`) aparece como texto cru, sem badge colorido. | `admin/payments/page.tsx` |
| 6 | **Invoice `totalAmount` não existe** — Frontend lê `inv.totalAmount` mas modelo Invoice só tem `amount`. | Valor da fatura sempre mostra "Grátis" no histórico. | `invoices/page.tsx` |
| 7 | **Upgrade não faz nada no Stripe** — Calcula diferença de preço (`oldPrice`/`newPrice`) mas a lógica de pro-rata é dead code; nunca chama API do Stripe para alterar a subscription. | Mudança de plano não atualiza cobrança recorrente no Stripe. | `subscriptions.service.ts:115-137` |

### 🟡 Problemas de Configuração

| # | Problema | Impacto |
|---|---|---|
| 8 | `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` ausentes do `docker-compose.prod.yml` — o compose de produção só passa `MERCADO_PAGO_*`. | API em produção iniciaria com `Stripe()` usando fallback `'sk_test_placeholder'`, quebrando todas as chamadas ao Stripe. |
| 9 | Stripe vars ausentes de `.env.example` e `turbo.json` `globalEnv`. | Outros desenvolvedores não sabem que precisam configurar variáveis do Stripe. |
| 10 | `stripe` no `apps/web/package.json` nunca é importado — dependência fantasma. | Peso desnecessário no bundle. |
| 11 | `mercadopago` no `apps/api/package.json` nunca é importado — dependência fantasma. | Peso desnecessário no bundle. |

### 🟢 Funcionalidades Incompletas

| # | Item | Status |
|---|---|---|
| 12 | **Portal de Billing do Stripe** — `StripeService.createBillingPortalSession()` existe mas nunca exposto em endpoint. | Sem tela para cliente gerenciar cartão/forma de pagamento. |
| 13 | **Admin plans** — Página é mock estático com dados hardcoded. `SubscriptionsService.createPlan/updatePlan` existem na API mas sem endpoints REST expostos. | Sem CRUD de planos no admin. |
| 14 | **Settings Billing** — Página inteira é mock estático (`currentPlan` e `invoices` hardcoded). | Sem utilidade real. |
| 15 | **Geração de PDF** — Modelo Invoice tem `pdfUrl` e `xmlUrl` mas nada gera PDF ou NF-e. | Sem download de fatura. |
| 16 | **Módulo webhooks** — `apps/api/src/modules/webhooks/` existe como pasta vazia, não registrado em `app.module.ts`. | Código morto. |
| 17 | **Trial sem cartão** — O fluxo atual sempre cria checkout no Stripe mesmo para planos com trial; não há opção de "começar trial sem informar pagamento". | Barreira de conversão para novos usuários. |
| 18 | **Histórico de invoices no frontend** — Lê campo inexistente `totalAmount`, links de PDF quebrados. | Experiência ruim. |

---

## 7. Arquitetura de Arquivos

```
apps/api/src/modules/
├── subscriptions/
│   ├── subscriptions.module.ts      — Registra controller + service
│   ├── subscriptions.controller.ts  — 10 endpoints REST
│   └── subscriptions.service.ts     — Lógica de plans, subscriptions, coupons, invoices
│
├── payments/
│   ├── payments.module.ts           — Registra controller + services (StripeService incluso)
│   ├── payments.controller.ts       — 6 endpoints REST + webhook
│   ├── payments.service.ts          — Orquestração: checkout, webhook handler, invoices
│   └── stripe.service.ts            — Adaptador Stripe SDK (checkout, webhook, billing portal)
│
├── admin/
│   ├── admin.controller.ts          — Endpoints admin (subscriptions, payments)
│   └── admin.service.ts             — Queries agregadas (listagem, dashboard, MRR)
│
├── webhooks/                        — ❌ Pasta vazia, não registrada
│
├── config/
│   └── config.service.ts            — Lê STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, MERCADO_PAGO_*
│
└── app.module.ts                    — Importa PaymentsModule, SubscriptionsModule

apps/web/src/app/
├── (app)/subscriptions/
│   ├── page.tsx                     — Dashboard de assinatura (status, ações, faturas)
│   ├── plans/page.tsx               — Grid de planos e preços
│   ├── checkout/page.tsx            — Página de checkout (cupom, resumo, redirecionar Stripe)
│   └── invoices/page.tsx            — Histórico de faturas
│
├── (app)/settings/billing/
│   └── page.tsx                     — ❌ Mock estático (não conectado à API)
│
├── admin/
│   ├── plans/page.tsx               — ❌ Mock estático (dados hardcoded)
│   ├── subscriptions/page.tsx       — ✅ Lista real via adminApi
│   └── payments/page.tsx            — ⚠️ Lista real mas STATUS_LABELS quebrado
│
└── lib/
    └── api-services.ts              — subscriptionsApi, paymentsApi, adminApi

apps/api/prisma/
├── schema.prisma                    — Models: Plan, Subscription, Coupon, Payment, Invoice
└── seed.ts                          — 4 planos seedados (stripePriceId = null)

docker/
├── docker-compose.dev.yml           — Postgres, Redis, MinIO (sem app containers)
└── docker-compose.prod.yml          — ⚠️ Só passa MERCADO_PAGO_*, faltam STRIPE_*
```

---

## 8. O Que Falta Para Produção

### 🔴 Bloqueantes (o sistema não funciona sem isso)

1. **Configurar Stripe Dashboard**
   - Criar Products e Prices no Stripe para cada plano
   - Preencher `stripePriceId` e `stripeProductId` no seed ou banco de dados
   - Obter `STRIPE_SECRET_KEY` (modo teste: `sk_test_...`)

2. **Configurar Webhook no Stripe**
   - Apontar para `https://api.nutriguard.com.br/api/v1/payments/webhook`
   - Eventos necessários: `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Obter `STRIPE_WEBHOOK_SECRET` (`whsec_...`)

3. **Adicionar env vars no `docker-compose.prod.yml`**
   ```yaml
   api:
     environment:
       - STRIPE_SECRET_KEY=${STRIPE_SECRET_KEY}
       - STRIPE_WEBHOOK_SECRET=${STRIPE_WEBHOOK_SECRET}
   ```

4. **Corrigir cupom `stripeCouponId`**
   - Opção A: Adicionar campo `stripeCouponId String?` ao modelo `Coupon` no schema
   - Opção B: Remover a funcionalidade de cupom via Stripe (usar apenas desconto local no `price_data`)

5. **Propagar cancel/upgrade para o Stripe**
   - `SubscriptionsService.cancelSubscription` → chamar `StripeService.cancelSubscription(stripeSubscriptionId)`
   - `SubscriptionsService.upgradePlan` → chamar `stripe.subscriptions.update()` para alterar o Price

### 🟡 Importantes (experiência quebrada)

6. Corrigir `data.discount` vs `discountAmount` no checkout (`checkout/page.tsx:53`)
7. Corrigir "Alterar Plano" passando `plan.id` em vez de `plan.slug` (`subscriptions/page.tsx`)
8. Corrigir `STATUS_LABELS` no admin payments (`admin/payments/page.tsx`)
9. Corrigir `inv.totalAmount` → `inv.amount` nas invoices (`invoices/page.tsx`)
10. Expor endpoint de Billing Portal do Stripe para gerenciamento de forma de pagamento
11. Limpar dependências não usadas: remover `mercadopago` do `apps/api/package.json` e `stripe` do `apps/web/package.json`

### 🟢 Desejáveis (qualidade e completude)

12. Implementar CRUD de planos no admin (conectar página mock à API)
13. Conectar página settings/billing à API real
14. Implementar geração de PDF de fatura/NF-e
15. Suporte real a trial sem cartão de crédito
16. Decidir sobre Mercado Pago: remover campos do schema ou implementar o gateway
17. Remover módulo `webhooks/` vazio
18. Adicionar `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` ao `.env.example` e `turbo.json`

---

## 9. Resumo Visual do Fluxo de Dados

```
Stripe Dashboard                    NestJS API                         Banco (PostgreSQL)
─────────────────                   ──────────                         ──────────────────
                                    
Products & Prices  ──── seed.ts ──> Plan (stripePriceId)
                                    |
Checkout Session  <── create ──────┤
    │                               │
    │  checkout.session             │
    │  .completed                   │
    └──── webhook ─────────────────>│
                                    │── Payment (APPROVED)
                                    │── Subscription (ACTIVE/TRIALING)
                                    │── Company (status updated)
                                    │── Invoice (gerada)
                                    │
Renovação (Stripe)                  │
    │                               │
    ├── invoice.paid ──────────────>│── Subscription.status = ACTIVE
    │                               │── Invoice.paidAt = now
    │                               │
    ├── customer.subscription       │
    │   .updated ──────────────────>│── Sincroniza status/período
    │                               │
    └── customer.subscription       │
        .deleted ──────────────────>│── Subscription.status = CANCELLED
```

---

## 10. Estimativa de Esforço

| Categoria | Itens | Esforço estimado |
|---|---|---|
| 🔴 Bloqueantes (5 itens) | Configurar Stripe, webhook, env vars, corrigir cupom, propagar cancel/upgrade | **2-3 dias** |
| 🟡 Importantes (6 itens) | Corrigir bugs de UI, billing portal, limpar dependências | **1-2 dias** |
| 🟢 Desejáveis (7 itens) | CRUD admin, PDF, trial sem cartão, cleanup | **3-5 dias** |
| **Total** | **18 itens** | **6-10 dias** |

---

> **Conclusão:** O sistema está com ~60% de progresso. A estrutura está bem montada, o fluxo Stripe funciona na essência (checkout → webhook → subscription), mas há bugs críticos em cupons, cancelamento e upgrade, além de configuração de produção incompleta. Com os 5 itens bloqueantes resolvidos (~2-3 dias), o core de pagamentos ficaria funcional para um MVP.
