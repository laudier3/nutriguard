#!/usr/bin/env bash
# ===================================================================
# deploy-vps.sh — Instala o NutriGuards em uma VPS (Ubuntu/Debian)
#
# Pré-requisitos da VPS:
#   - Ubuntu 22.04/24.04 ou Debian 12
#   - mínimo 2 vCPU / 4 GB RAM (recomendado 4 vCPU / 8 GB — o build
#     do Next.js precisa de ~2 GB de RAM; o script cria swap se faltar)
#   - portas 80 e 443 liberadas no firewall
#
# Uso (na VPS):
#   git clone https://github.com/laudier3/nutriguard.git
#   cd nutriguard
#   sudo bash deploy-vps.sh
#
# O script é idempotente: pode rodar de novo para atualizar
# (git pull && sudo bash deploy-vps.sh).
# ===================================================================
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/laudier3/nutriguard.git}"
COMPOSE_FILE="docker/docker-compose.prod.yml"
SWAP_SIZE_MB=2048

info()  { echo -e "\n\033[1;36m==>\033[0m $*"; }
ok()    { echo -e "\033[1;32m✓\033[0m $*"; }
fail()  { echo -e "\033[1;31m✗ $*\033[0m" >&2; exit 1; }

# ── 1. Pre-flight ───────────────────────────────────────────────────
[ "$(id -u)" -eq 0 ] || fail "Rode com sudo: sudo bash deploy-vps.sh"

if ! grep -qiE 'ubuntu|debian' /etc/os-release; then
  fail "Sistema não suportado: use Ubuntu 22.04/24.04 ou Debian 12"
fi

# ── 2. Docker + Compose plugin ──────────────────────────────────────
if ! command -v docker >/dev/null 2>&1; then
  info "Instalando Docker..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y ca-certificates curl
  curl -fsSL https://get.docker.com | sh
fi

if ! docker compose version >/dev/null 2>&1; then
  fail "Plugin 'docker compose' não encontrado — instale com: apt-get install -y docker-compose-plugin"
fi
ok "Docker $(docker --version | awk '{print $3}') pronto"

# ── 3. Swap (o build do Next.js precisa de RAM) ─────────────────────
RAM_MB=$(free -m | awk '/^Mem:/{print $2}')
if [ "$RAM_MB" -lt 4096 ] && ! swapon --show | grep -q .; then
  info "VPS com ${RAM_MB}MB de RAM e sem swap — criando swap de ${SWAP_SIZE_MB}MB para o build..."
  fallocate -l ${SWAP_SIZE_MB}M /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=${SWAP_SIZE_MB}
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  ok "Swap ativado"
fi

# ── 4. Código-fonte ─────────────────────────────────────────────────
if [ -f package.json ] && [ -d docker ]; then
  REPO_DIR="$PWD"
  ok "Repositório detectado em $REPO_DIR"
else
  REPO_DIR="/opt/nutriguard"
  if [ ! -d "$REPO_DIR/.git" ]; then
    info "Clonando o repositório..."
    git clone "$REPO_URL" "$REPO_DIR"
  fi
  ok "Repositório em $REPO_DIR"
fi
cd "$REPO_DIR"

# ── 5. Variáveis de ambiente (.env) ─────────────────────────────────
if [ -f .env ]; then
  ok "Arquivo .env já existe — mantendo as configurações atuais"
else
  info "Configuração inicial — responda as perguntas (segredos não são exibidos)"
  printf "Domínio (ex.: app.meusite.com) — Enter para usar o IP da VPS: "
  read -r DOMAIN
  if [ -z "$DOMAIN" ]; then
    PUBLIC_IP=$(curl -fsSL --max-time 10 https://api.ipify.org || echo "SEU-IP")
    APP_URL="http://${PUBLIC_IP}"
    API_URL="http://${PUBLIC_IP}"
    MAIL_FROM_ADDR="noreply@nutriguards.com.br"
  else
    APP_URL="https://${DOMAIN}"
    API_URL="https://${DOMAIN}"
    MAIL_FROM_ADDR="no-reply@${DOMAIN}"
  fi

  printf "Chave do Resend (KEY_RESEND, começa com re_) — Enter para pular: "
  read -rs KEY_RESEND; echo

  printf "Access token do Mercado Pago — Enter para pular: "
  read -rs MP_ACCESS; echo
  printf "Public key do Mercado Pago — Enter para pular: "
  read -rs MP_PUBLIC; echo
  printf "Webhook secret do Mercado Pago — Enter para pular: "
  read -rs MP_WEBHOOK; echo
  printf "Secret key do Stripe — Enter para pular: "
  read -rs STRIPE_SECRET; echo
  printf "Webhook secret do Stripe — Enter para pular: "
  read -rs STRIPE_WEBHOOK; echo

  printf "Usa armazenamento S3 para uploads (AWS / Cloudflare R2 / MinIO)? [s/N] "
  read -r USE_S3
  S3_ENDPOINT=""; S3_ACCESS=""; S3_SECRET=""; S3_BUCKET=""; S3_REGION="us-east-1"
  if [ "$USE_S3" = "s" ] || [ "$USE_S3" = "S" ]; then
    printf "Endpoint S3 (ex.: https://s3.amazonaws.com): "
    read -r S3_ENDPOINT
    printf "Access key: "
    read -rs S3_ACCESS; echo
    printf "Secret key: "
    read -rs S3_SECRET; echo
    printf "Bucket: "
    read -r S3_BUCKET
    printf "Região (Enter = us-east-1): "
    read -r S3_REGION_IN
    [ -n "$S3_REGION_IN" ] && S3_REGION="$S3_REGION_IN"
  fi

  umask 077
  cat > .env <<EOF
# Gerado pelo deploy-vps.sh em $(date -u +%Y-%m-%dT%H:%M:%SZ)
NODE_ENV=production
PORT=3001

# Banco de dados e Redis (senhas geradas automaticamente)
DB_USER=nutriguard
DB_PASSWORD=$(openssl rand -hex 32)
DB_NAME=nutriguard
REDIS_PASSWORD=$(openssl rand -hex 32)

# JWT
JWT_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_EXPIRATION=7d

# URLs públicas
APP_URL=${APP_URL}
API_URL=${API_URL}

# Emails (Resend) — MAIL_FROM é apenas o endereço (o nome vem do código)
# Ajuste se o domínio de envio verificado no Resend for outro
KEY_RESEND=${KEY_RESEND}
RESEND_API_KEY=
MAIL_FROM=${MAIL_FROM_ADDR}

# Pagamentos (opcional)
MERCADO_PAGO_ACCESS_TOKEN=${MP_ACCESS}
MERCADO_PAGO_PUBLIC_KEY=${MP_PUBLIC}
MERCADO_PAGO_WEBHOOK_SECRET=${MP_WEBHOOK}
MERCADO_PAGO_SANDBOX=false
STRIPE_SECRET_KEY=${STRIPE_SECRET}
STRIPE_WEBHOOK_SECRET=${STRIPE_WEBHOOK}

# Armazenamento de uploads (S3-compatível: AWS, Cloudflare R2, MinIO)
S3_ENDPOINT=${S3_ENDPOINT}
S3_ACCESS_KEY=${S3_ACCESS}
S3_SECRET_KEY=${S3_SECRET}
S3_BUCKET=${S3_BUCKET}
S3_REGION=${S3_REGION}

TWO_FACTOR_APP_NAME=NutriGuards
EOF
  ok ".env criado (segredos gerados — nada foi exibido na tela)"

  if [ -z "$KEY_RESEND" ]; then
    echo "  ⚠ Sem KEY_RESEND a API funciona, mas os emails caem no modo log."
  fi
fi

# ── 6. Certificado SSL bootstrap (self-signed — troque pelo certbot) ─
if [ ! -f docker/nginx/ssl/fullchain.pem ]; then
  info "Gerando certificado self-signed (provisório)..."
  mkdir -p docker/nginx/ssl
  openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
    -keyout docker/nginx/ssl/privkey.pem \
    -out docker/nginx/ssl/fullchain.pem \
    -subj "/CN=${DOMAIN:-localhost}" >/dev/null 2>&1
  ok "Certificado provisório criado"
fi

# ── 7. Build + subir o stack ────────────────────────────────────────
info "Construindo as imagens (api, web) — pode levar alguns minutos..."
docker compose --env-file .env -f "$COMPOSE_FILE" up -d --build
ok "Containers no ar"

# ── 8. Migrations do banco ──────────────────────────────────────────
info "Aplicando migrações do Prisma..."
MIGRATED=0
for i in $(seq 1 15); do
  if docker compose --env-file .env -f "$COMPOSE_FILE" exec -T api npx prisma migrate deploy; then
    MIGRATED=1
    break
  fi
  echo "  (tentativa $i/15 — aguardando o Postgres...)"
  sleep 5
done
[ "$MIGRATED" -eq 1 ] || fail "Não foi possível aplicar as migrações"
ok "Migrações aplicadas"

# ── 9. Seed (opcional) ──────────────────────────────────────────────
printf "\nRodar o seed (planos de exemplo, permissões)? [s/N] "
read -r SEED
if [ "$SEED" = "s" ] || [ "$SEED" = "S" ]; then
  docker compose --env-file .env -f "$COMPOSE_FILE" exec -T api npx ts-node prisma/seed.ts
  ok "Seed executado"
fi

# ── 10. Resumo final ────────────────────────────────────────────────
PUBLIC_IP=$(curl -fsSL --max-time 10 https://api.ipify.org || echo "IP")
echo
echo "════════════════════════════════════════════════════════════════"
echo "  NutriGuards instalado! 🎉"
echo
echo "  Status:        docker compose --env-file .env -f $COMPOSE_FILE ps"
echo "  Logs:          docker compose --env-file .env -f $COMPOSE_FILE logs -f api"
echo
[ -n "${DOMAIN:-}" ] && echo "  Acesso:        https://$DOMAIN" || echo "  Acesso:        http://$PUBLIC_IP (aceite o aviso do certificado)"
echo "  Atualizar:     cd $REPO_DIR && git pull && sudo bash deploy-vps.sh"
echo
echo "  Próximo passo (HTTPS real): aponte o DNS do domínio para $PUBLIC_IP"
echo "  e use o certbot para emitir o certificado em docker/nginx/ssl/."
echo "════════════════════════════════════════════════════════════════"
