#!/usr/bin/env bash
# ===================================================================
# fix-vps-web.sh — restaura o container web após o crash do
# docker-compose v1 (KeyError: 'ContainerConfig' na engine 29.x)
#
# Uso (na VPS, dentro de /home/nutriguard):
#   git pull && sudo bash fix-vps-web.sh
#
# Idempotente: pode rodar quantas vezes quiser.
# ===================================================================
set -euo pipefail

COMPOSE_FILE="docker/docker-compose.prod.yml"

info()  { echo -e "\n\033[1;36m==>\033[0m $*"; }
ok()    { echo -e "\033[1;32m✓\033[0m $*"; }
fail()  { echo -e "\033[1;31m✗ $*\033[0m" >&2; exit 1; }

# ── 0. Pre-flight ────────────────────────────────────────────────────
[ "$(id -u)" -eq 0 ] || fail "Rode com sudo: sudo bash fix-vps-web.sh"

if [ ! -f "$COMPOSE_FILE" ]; then
  cd /home/nutriguard
fi
[ -f "$COMPOSE_FILE" ] || fail "Não achei $COMPOSE_FILE — rode dentro de /home/nutriguard"

# ── 1. Garante o plugin compose v2 (o v1 Python crasha na engine 29.x) ──
if ! docker compose version >/dev/null 2>&1; then
  info "Plugin docker-compose v2 não encontrado — instalando..."
  apt-get update -y
  apt-get install -y docker-compose-plugin
fi
docker compose version >/dev/null 2>&1 || fail "docker compose (v2) indisponível mesmo após instalação"
ok "docker compose v2 pronto"

# ── 2. Estado atual dos containers NutriGuards ────────────────────────
info "Estado atual dos containers:"
docker ps -a --format 'table {{.Names}}\t{{.Status}}' | grep -E 'NAMES|nutriguard' || true

# ── 3. Sobe o stack com o v2 (recria só o que mudou — o web) ─────────
info "Subindo o stack (recria o nutriguard-web com a imagem já buildada)..."
docker compose --env-file .env -f "$COMPOSE_FILE" up -d
ok "Stack no ar"

# ── 4. Aguarda o web responder na porta 3000 ──────────────────────────
info "Aguardando o web responder..."
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null http://localhost:3000 2>/dev/null; then
    break
  fi
  sleep 2
done

# ── 5. Status final ───────────────────────────────────────────────────
info "Status final:"
docker compose --env-file .env -f "$COMPOSE_FILE" ps

HTTP=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000 || echo "000")
if [ "$HTTP" = "200" ]; then
  ok "Web respondendo 200 — teste https://nutriguards.com.br/settings"
else
  fail "Web ainda sem resposta (HTTP $HTTP). Logs: docker compose --env-file .env -f $COMPOSE_FILE logs --tail=50 web"
fi
