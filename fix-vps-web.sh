#!/usr/bin/env bash
# ===================================================================
# fix-vps-web.sh — restaura o container web após o crash do
# docker-compose v1 (KeyError: 'ContainerConfig' na engine 29.x)
#
# Uso (na VPS, dentro de /home/nutriguard):
#   sudo bash fix-vps-web.sh
#
# Idempotente: pode rodar quantas vezes quiser. Faz git pull sozinho.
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

# ── 1. Atualiza o código ──────────────────────────────────────────────
if [ -d .git ]; then
  info "Atualizando o repositório (git pull --ff-only)..."
  git pull --ff-only origin main || fail "git pull falhou — confira com git status e resolva antes de rodar de novo"
  ok "Repositório em $(git rev-parse --short HEAD)"
fi

# ── 2. Garante o compose v2 (o v1 Python crasha na engine 29.x) ─────────
# O apt do Ubuntu 22.04 não tem o pacote sem o repo oficial do Docker,
# então instala o binário direto do GitHub (independe de repositório).
if docker compose version >/dev/null 2>&1; then
  DC="docker compose"
elif [ -x /usr/local/lib/docker/cli-plugins/docker-compose ]; then
  DC="/usr/local/lib/docker/cli-plugins/docker-compose"
else
  info "Compose v2 não encontrado — instalando binário do GitHub..."
  PLUGIN_DIR="/usr/local/lib/docker/cli-plugins"
  mkdir -p "$PLUGIN_DIR"
  curl -fSL --retry 3 "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64" \
    -o "$PLUGIN_DIR/docker-compose"
  chmod +x "$PLUGIN_DIR/docker-compose"
  DC="/usr/local/lib/docker/cli-plugins/docker-compose"
fi
$DC version >/dev/null 2>&1 || fail "compose v2 indisponível mesmo após instalação"
ok "compose v2 pronto ($DC)"

# ── 3. Remove containers web órfãos do crash do v1 ──────────────────────
# O v1 deixou um container com nome temporário (ex.: 646e1b965e91_nutriguard-web)
# e removeu o nutriguard-web original — sobrou o 502. Só remove saídos (exited).
LEFTOVERS=$(docker ps -aq --filter status=exited --filter name=nutriguard-web || true)
if [ -n "$LEFTOVERS" ]; then
  info "Removendo container(s) web órfãos do crash: $LEFTOVERS"
  docker rm $LEFTOVERS
else
  ok "Nenhum container web órfão"
fi

# ── 4. Estado atual dos containers NutriGuards ────────────────────────
info "Estado atual dos containers:"
docker ps -a --format 'table {{.Names}}\t{{.Status}}' | grep -E 'NAMES|nutriguard' || true

# ── 5. Sobe o stack com o v2 ──────────────────────────────────────────
info "Subindo o stack..."
$DC --env-file .env -f "$COMPOSE_FILE" up -d
ok "Stack no ar"

# ── 6. Aguarda o web responder na porta 3000 ──────────────────────────
info "Aguardando o web responder..."
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null http://localhost:3000 2>/dev/null; then
    break
  fi
  sleep 2
done

# ── 7. Status final ───────────────────────────────────────────────────
info "Status final:"
$DC --env-file .env -f "$COMPOSE_FILE" ps

HTTP=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000 || echo "000")
if [ "$HTTP" = "200" ]; then
  ok "Web respondendo 200 — teste https://nutriguards.com.br/settings"
else
  fail "Web ainda sem resposta (HTTP $HTTP). Logs: $DC --env-file .env -f $COMPOSE_FILE logs --tail=50 web"
fi
