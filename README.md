# 🛡️ NutriGuards

**SaaS de Gestão para Consultores de Alimentos — Segurança Alimentar e Conformidade Sanitária**

Plataforma completa para consultores de alimentos, nutricionistas, engenheiros de alimentos e estabelecimentos do setor alimentício. Gerencie clientes, inspeções, documentos, checklists e conformidade sanitária em um só lugar.

---

## 🚀 Tech Stack

| Camada | Tecnologia |
|--------|-----------|
| **Frontend** | Next.js 15, React 19, TypeScript, TailwindCSS 4, Shadcn/UI, Framer Motion |
| **Backend** | NestJS 11, TypeScript, Prisma ORM |
| **Database** | PostgreSQL 17 |
| **Cache** | Redis 7 |
| **Storage** | S3-compatible (MinIO) |
| **Auth** | JWT + Refresh Token + 2FA |
| **Payments** | Mercado Pago (PIX, Cartão, Boleto) |
| **Infra** | Docker, NGINX, Turborepo |

---

## 📁 Estrutura do Projeto

```
nutriguard/
├── apps/
│   ├── web/          # Frontend Next.js 15
│   └── api/          # Backend NestJS
├── packages/
│   ├── shared/       # Tipos e constantes compartilhados
│   └── config/       # Configurações (ESLint, TSConfig)
├── docker/           # Docker Compose e configurações
└── docs/             # Documentação
```

---

## 🛠️ Setup Local

### Pré-requisitos

- Node.js >= 20
- npm >= 10
- Docker e Docker Compose
- Git

### 1. Clone e instale

```bash
git clone <repo-url> nutriguard
cd nutriguard
npm install
```

### 2. Configure o ambiente

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

### 3. Inicie a infraestrutura

```bash
npm run docker:dev
```

Isso inicia PostgreSQL, Redis e MinIO em containers Docker.

### 4. Execute as migrações do banco

```bash
cd apps/api
npx prisma migrate dev --name init
npx prisma generate
cd ../..
```

### 5. Inicie o projeto

```bash
npm run dev
```

- **Frontend:** http://localhost:3000
- **API:** http://localhost:3001
- **Swagger:** http://localhost:3001/api/docs
- **MinIO Console:** http://localhost:9001

---

## 🔐 Funcionalidades Principais

### Módulos

- ✅ **Dashboard** — KPIs, gráficos, agenda, notificações
- ✅ **Clientes** — Cadastro completo, CNPJ/CPF, segmentos, histórico
- ✅ **Checklists** — Construtor visual, categorias, pesos, fotos, assinatura digital
- ✅ **Inspeções** — Registro completo, não conformidades, plano de ação, GPS
- ✅ **Relatórios** — PDF com logo, fotos, assinatura e QR Code
- ✅ **Documentos** — POP, Manuais, Registros, Versionamento
- ✅ **Receitas** — Ingredientes, custo, tabela nutricional automática
- ✅ **Rotulagem** — Gerador ANVISA (RDC 429, IN 75), alergênicos
- ✅ **Fornecedores** — Cadastro, avaliação, certificados
- ✅ **Estoque** — Produtos, lotes, validades, alertas
- ✅ **Financeiro** — Fluxo de caixa, receitas, despesas
- ✅ **CRM** — Funil, leads, contatos, orçamentos
- ✅ **Contratos** — Assinatura eletrônica, renovação automática
- ✅ **Treinamentos** — Cursos, vídeos, avaliações, certificados
- ✅ **Assinaturas** — Planos Free, Starter, Profissional, Enterprise
- ✅ **Mercado Pago** — Checkout transparente, PIX, cartão, boleto
- ✅ **Afiliados** — Programa próprio com tracking e comissões
- ✅ **Admin** — Painel administrativo completo

### Segurança

- 🔒 JWT + Refresh Token
- 🔒 2FA (Two-Factor Authentication)
- 🔒 RBAC (Role-Based Access Control)
- 🔒 Multi-tenancy (isolamento por empresa)
- 🔒 LGPD compliance
- 🔒 Rate limiting
- 🔒 Audit logs
- 🔒 Criptografia de dados sensíveis

---

## 📄 Licença

Este software é proprietário. Todos os direitos reservados © 2026 NutriGuards.

---

## 👨‍💻 Desenvolvimento

### Comandos

```bash
npm run dev          # Inicia todos os apps em dev
npm run build        # Build de produção
npm run lint         # Lint em todos os arquivos
npm run test         # Testes unitários
npm run test:e2e     # Testes end-to-end
npm run db:studio    # Prisma Studio (gerenciar banco)
npm run db:migrate   # Executar migrações
npm run docker:dev   # Iniciar infraestrutura Docker
```

### Padrões de Código

- **SOLID** principles
- **DDD** onde aplicável
- **Clean Code**
- Commits semânticos (Conventional Commits)
