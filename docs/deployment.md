# NutriGuard — Guia de Deploy

## Pré-requisitos

- Servidor Linux (Ubuntu 22.04+ recomendado)
- Docker 24+ e Docker Compose v2+
- Node.js 22 (para builds locais)
- Domínio configurado com DNS apontando para o servidor
- Certificado SSL (Let's Encrypt)

---

## Deploy Rápido com Docker

### 1. Clone o repositório

```bash
git clone <repo-url> /opt/nutriguard
cd /opt/nutriguard
```

### 2. Configure as variáveis de ambiente

```bash
cp .env.example .env
nano .env
```

Preencha todas as variáveis:

```env
# Database
DB_USER=nutriguard
DB_PASSWORD=<senha-forte>
DB_NAME=nutriguard

# Redis
REDIS_PASSWORD=<senha-forte>

# JWT
JWT_SECRET=<chave-secreta-256bit>
JWT_REFRESH_SECRET=<outra-chave-secreta>

# S3 (DigitalOcean Spaces / AWS S3 / MinIO)
S3_ENDPOINT=https://nyc3.digitaloceanspaces.com
S3_ACCESS_KEY=<access-key>
S3_SECRET_KEY=<secret-key>
S3_BUCKET=nutriguard-prod

# URLs
APP_URL=https://nutriguard.com.br
API_URL=https://api.nutriguard.com.br

# Email
RESEND_API_KEY=<resend-api-key>

# Mercado Pago
MERCADO_PAGO_ACCESS_TOKEN=<access-token-producao>
MERCADO_PAGO_PUBLIC_KEY=<public-key>
MERCADO_PAGO_WEBHOOK_SECRET=<webhook-secret>
MERCADO_PAGO_SANDBOX=false
```

### 3. Inicie os serviços

```bash
docker compose -f docker/docker-compose.prod.yml up -d
```

### 4. Execute as migrações e seed

```bash
docker exec nutriguard-api npx prisma migrate deploy
docker exec nutriguard-api npx prisma db seed
```

### 5. Configure SSL com Certbot

```bash
apt install certbot
certbot certonly --webroot -w /var/www/certbot -d nutriguard.com.br -d api.nutriguard.com.br
ln -s /etc/letsencrypt/live/nutriguard.com.br/fullchain.pem docker/nginx/ssl/fullchain.pem
ln -s /etc/letsencrypt/live/nutriguard.com.br/privkey.pem docker/nginx/ssl/privkey.pem
docker compose -f docker/docker-compose.prod.yml restart nginx
```

---

## Deploy Manual (sem Docker)

### API

```bash
cd apps/api
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
npm run start:prod
```

### Frontend

```bash
cd apps/web
npm ci
npm run build
npm run start
```

---

## Health Check

```bash
# API
curl https://api.nutriguard.com.br/api/v1/health

# Frontend
curl https://nutriguard.com.br
```

---

## Backup

### Banco de Dados

```bash
# Backup
docker exec nutriguard-db pg_dump -U nutriguard nutriguard > backup_$(date +%Y%m%d).sql

# Restore
docker exec -i nutriguard-db psql -U nutriguard nutriguard < backup_20260101.sql
```

### Arquivos (S3)

Use `rclone` ou `awscli` para sincronizar o bucket S3:

```bash
aws s3 sync s3://nutriguard-prod ./s3-backup/
```

---

## Monitoramento

```bash
# Logs
docker compose -f docker/docker-compose.prod.yml logs -f api
docker compose -f docker/docker-compose.prod.yml logs -f nginx

# Status
docker compose -f docker/docker-compose.prod.yml ps

# Métricas do sistema
docker stats
```

---

## Atualização

```bash
git pull origin main
docker compose -f docker/docker-compose.prod.yml build
docker compose -f docker/docker-compose.prod.yml up -d
docker exec nutriguard-api npx prisma migrate deploy
```

---

## Troubleshooting

### API não inicia
```bash
docker logs nutriguard-api
# Verificar: DATABASE_URL, Redis connection
```

### Erro de CORS
Verificar se `APP_URL` e `API_URL` estão corretos no `.env`.

### Webhook Mercado Pago não recebe
Verificar se a URL do webhook está configurada no painel do Mercado Pago como:
`https://api.nutriguard.com.br/api/v1/payments/webhook`

🚀 Para Rodar

# Desenvolvimento
cd nutriguard
cp .env.example .env
npm run docker:dev          # Sobe PostgreSQL, Redis, MinIO
cd apps/api && npx prisma db push && npx prisma db seed
cd ../.. && npm run dev     # Inicia API + Web

# Produção
docker compose -f docker/docker-compose.prod.yml up -d

Credenciais demo: demo@nutriguard.com.br / Demo@123
Admin: admin@nutriguard.com.br / Admin@123