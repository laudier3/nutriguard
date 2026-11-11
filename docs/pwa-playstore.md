# NutriGuards — Publicação na Google Play Store (PWA/TWA)

Guia operacional para gerar o pacote Android e publicar no Google Play.
**Identificador Android obrigatório: `br.com.nutriguards.app`.**

> ⚠️ Este guia supõe que o PWA (manifest + service worker + HTTPS) já está
> no ar em `https://nutriguards.com.br`. Status atual: implementado (ver
> `public/manifest.webmanifest`, `public/sw.js` e `public/.well-known/assetlinks.json`).

---

## 1. Validar o PWA no PWABuilder

1. Acesse **https://www.pwabuilder.com**
2. Em "Enter the URL of your app", digite: `https://nutriguards.com.br`
3. Clique em **Start**. O PWABuilder avalia:
   - Web App Manifest (válido, ícones, start_url, scope, display standalone);
   - Service Worker (registrado em `/sw.js`, escopo `/`);
   - HTTPS válido;
   - Responsividade.
4. A pontuação deve ficar alta (ícones, manifest e SW estão completos).
   O campo de *screenshots* do manifest é opcional e já está preenchido com
   capturas reais (`/screenshots/screen-home-*.png`).

Se algum aviso aparecer, ele será específico — corrija antes de prosseguir.

## 2. Gerar o pacote Android (TWA)

1. Ainda no PWABuilder, na seção **Android**, clique em **Package for stores**.
2. Configure:
   - **Package ID**: `br.com.nutriguards.app` (obrigatório — não alterar);
   - **App name**: `NutriGuards`;
   - **App version / version code**: começando em `1.0.0` / `1`;
   - **Host**: `nutriguards.com.br`;
   - **Start URL**: `https://nutriguards.com.br/dashboard`;
   - **Display mode**: `standalone`;
   - **Splash screen**: usar o fundo `#faf8f5` e o ícone `icon-maskable-512.png`
     (identidade visual real do NutriGuards).
3. Clique em **Generate / Download** — o PWABuilder entrega um ZIP com o
   projeto Android (Bubblewrap) ou o AAB pronto.

## 3. Assinatura (certificado) e SHA-256

O Google Play exige que o app seja assinado. Existem dois caminhos:

### Opção A — Play App Signing (recomendado)
1. Gere a chave de upload **uma única vez** (guarde-a em local seguro):
   ```bash
   keytool -genkey -v \
     -keystore nutriguards-upload.jks \
     -alias nutriguards \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. No Google Play Console, o Google gera o **certificado de assinatura do
   app** (App Signing Key). É o SHA-256 **deste** certificado que vai no
   `assetlinks.json`:
   - Play Console → App → *Setup* → *App integrity* → aba **App signing**
     → copie o valor **SHA-256 certificate fingerprint**.
3. Cole esse valor no arquivo `apps/web/public/.well-known/assetlinks.json`,
   substituindo a string `SUBSTITUA_PELO_SHA256_DO_CERTIFICADO_DE_ASSINATURA__...`
   (um valor por linha, no formato `AA:BB:CC:...` ou contínuo — ambos aceitos).

### Opção B — Assinatura própria (sem Play App Signing)
1. Assine o AAB com o seu keystore e extraia o fingerprint:
   ```bash
   keytool -list -v -keystore nutriguards-upload.jks -alias nutriguards | \
     grep -A1 "SHA256:" | tail -1
   ```
2. Coloque esse valor no `assetlinks.json` (mesmo procedimento acima).

> ⚠️ **Nunca invente um SHA-256.** O valor precisa ser exatamente o do
> certificado que assina o app publicado, senão a verificação do Digital
> Asset Links falha e o app abre em aba do navegador em vez de standalone.

## 4. Publicar o assetlinks.json (uma única vez)

1. Substitua o placeholder pelo SHA-256 real (seção 3) e faça o deploy:
   ```bash
   git add apps/web/public/.well-known/assetlinks.json
   git commit -m "feat(pwa): fingerprint real no assetlinks.json"
   git push
   # na VPS:
   cd /home/nutriguard && git pull && \
   docker compose -f docker/docker-compose.prod.yml up -d --build web
   ```
2. Valide:
   ```bash
   curl -I https://nutriguards.com.br/.well-known/assetlinks.json
   # Deve responder 200, Content-Type: application/json, sem redirecionamento
   curl https://nutriguards.com.br/.well-known/assetlinks.json
   ```
3. Teste no validador oficial do Google:
   **https://developers.google.com/digital-asset-links/tools/generator**
   — "Check statements" com `https://nutriguards.com.br` e
   `br.com.nutriguards.app`.
4. O nginx da VPS já possui `location = /.well-known/assetlinks.json` com
   proxy direto (sem micro-cache) — não são necessárias alterações.

## 5. Google Play Console

1. Acesse **https://play.google.com/console** com a conta da empresa.
2. Crie o app: nome **NutriGuards**, idioma padrão **Português do Brasil**.
3. Complete o *dashboard* de lançamento:
   - **Conteúdo do app**: política de privacidade (URL pública no site);
   - **Classificação etária** (questionário IARC);
   - **Classificação de conteúdo**;
   - **Segmentação**: 18+ ou conforme o questionário;
   - **Anúncios**: declarar se há anúncios (não há);
   - **Acesso ao app**: forneça credenciais de teste se o Play pedir
     (conta demo sem dados reais).
4. **Ficha da loja**: título, descrição, capturas reais (1280×720 mínimo —
   as capturas usadas no manifest servem como base), ícone 512×512
   (`icon-512.png`), feature graphic 1024×500.
5. **Preços**: Gratuito (o NutriGuards é freemium via Stripe, o que é
   permitido desde que a assinatura seja processada fora do Play Billing
   apenas quando o usuário foi adquirido fora da loja — consulte as
   políticas de Payments vigentes do Google Play antes do envio).
6. **Produção → Criar versão** → upload do **AAB** gerado pelo PWABuilder
   (ou assinado por você na Opção B).
7. Enviar para revisão. A revisão do Google costuma levar de algumas horas
   a alguns dias.

## 6. Rotina de atualização

A cada nova versão do app:
1. `git push` das mudanças → deploy na VPS (reconstruir `web`);
2. Bump da versão no PWABuilder e regenerar o AAB;
3. Upload da nova versão no Play Console (mesmo keystore!);
4. O SHA-256 do Play App Signing **não muda** — o `assetlinks.json` não
   precisa ser tocado (a menos que a chave de assinatura mude).

## 7. Pendências externas (para o dono)

| Pendência | Quem resolve | Como |
|---|---|---|
| Conta Google Play Console (US$ 25, única vez) | Dono | play.google.com/console |
| SHA-256 real do certificado | Dono (após gerar o app) | Seção 3 |
| Política de privacidade pública | Dono | Página no site |
| Credenciais de teste para o Play | Dono | Conta demo |

## 8. Integração avançada de PWA (11/2026)

Recursos adicionados na Missão C — todos com feature detection e fallback
silencioso; em navegadores sem suporte o app continua funcionando normal.
**Nenhum membro de manifest inventado** — apenas APIs standardizadas
(W3C/Chromium). Widgets, Edge Side Panel e Tabbed Display **não** foram
implementados: não existe padrão web para eles (ver seção 9).

| Recurso | Onde | Comportamento |
|---|---|---|
| Share Target | `manifest.share_target` + rota `/share-target` | Compartilhar texto/link do sistema abre o chat com o texto pré-preenchido; **envio só com o toque do usuário** (método GET, sem arquivos — upload automático é proibido) |
| File Handlers | `manifest.file_handlers` + `launchQueue` + rota `/file-handler` | Abrir PDF com o app instalado → pré-visualização **local** (Blob em memória, máx. 50 MB); nada é enviado ao servidor |
| Protocol Handlers | `manifest.protocol_handlers` (`web+nutriguards`) + `/?via-protocol=%s` | O conteúdo recebido é apenas **exibido** como texto (máx. 500 chars) e removido da URL — nunca executado |
| Window Controls Overlay | `display_override` + classe `wco` + CSS `env(titlebar-area-height)` | Desktop instalado (Chromium): o cabeçalho reserva a altura da barra de título; fora do WCO o padding é 0 |
| Note Taking | `manifest.note_taking.new_note_url` + rota `/quick-note` | Anotações rápidas salvas **apenas no dispositivo** (localStorage); em ChromeOS, `navigator.newNote` ativa o fluxo do sistema |
| Background Sync | `sw.js` handler `sync` + `registerBackgroundSync` | Ao voltar a conexão, revalida só o app shell público (offline/ícone) — **sem tokens, sem chamadas de API** |
| Periodic Background Sync | `sw.js` handler `periodicsync` + `registerPeriodicSync` | Atualização periódica (24h) do app shell; exige permissão do usuário — **recusa é respeitada** (denied) |

Segurança (regras do projeto):
- Nenhum token/senha/dado sensível é armazenado pelos novos recursos;
  o service worker não conhece credenciais e não consegue "furar" o login.
- Operações offline não contornam permissões: periodic sync sem permissão
  é tratado como `denied`, nunca contornado.
- Arquivos recebidos via File Handler nunca são enviados automaticamente.
- O protocolo `web+nutriguards` não dá acesso a nenhuma área autenticada.

## 9. Recursos NÃO implementados (sem padrão web)

| Recurso | Motivo |
|---|---|
| Widgets | Não existe padrão web para widgets de PWA; exigiria app nativo/TWA companion — fora do escopo |
| Edge Side Panel | API exclusiva de extensões do Edge, não é membro de manifest web |
| Tabbed Display | Modo experimental do ChromeOS sem API estável/documentação pública |

Avisos do PWABuilder sobre esses recursos **não foram silenciados com
implementações falsas** — permanecem como avisos honestos.
