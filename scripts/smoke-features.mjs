// Smoke test HTTP — auditoria e implementações da fase 11/2026:
//
//  A) Checklists: criação com TODOS os tipos de pergunta + alternativas de
//     múltipla/escolha única, edição de texto/alternativas (PATCH), execução
//     de inspeção com respostas persistidas (answerMap) e conclusão.
//  B) ASSENTOS (T1): plano PRO (5 usuários) + 3 adicionais → +R$ 60/mês;
//     remover 1 usuário → ajustado para +R$ 40/mês; reativar → volta a R$ 60.
//     (Cobrança real no Stripe = dependência externa documentada; aqui a
//     regra de cálculo e o resumo exposto na API são validados ponta a ponta.)
//  C) AFILIADOS (T2): clique → cookies (30 dias) → cadastro com vínculo →
//     SEM comissão no cadastro → 1º pagamento (webhook invoice.paid assinado,
//     whsec local) → conversão "pendente" aguardando 37 dias, saldo 0 →
//     simulação pós-37 dias → POST /affiliates/admin/process-releases →
//     liberação + crédito + notificação (idempotente) → renovação não duplica
//     → assinatura deletada no período de espera CANCELA a comissão pendente.
//  D) ABAS POR PLANO (T3): qualquer plano ativo (START/PRO/BUSINESS/ENTERPRISE)
//     libera todas as features no payload (só muda users incluídos); pacientes
//     permitidos com plano ativo e bloqueados sem assinatura vigente.
//  E) LEIS (T4): biblioteca acessível a qualquer usuário autenticado (inclusive
//     Free) — listagem/ordenação, meta com 8 categorias, busca, filtros por
//     categoria/ano/status, revogadas com sucessora (replacedBy), detalhe por
//     id, edição admin (lastVerifiedAt revertido na limpeza) e 401 sem token.
//
// Uso (API local rodando em 3001 + seed aplicado):
//   node scripts/smoke-features.mjs
// Requisitos: admin do seed (admin@nutriguards.com.br / Admin@123) e
// apps/api/.env com DATABASE_URL + STRIPE_WEBHOOK_SECRET. Limpa os registros
// criados ao final (e as sessões do usuário de teste, no início e no fim).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const requireFromApi = createRequire('/home/hk/projetos/nutriguard/apps/api/package.json');

// Lê apps/api/.env: DATABASE_URL (Prisma) e STRIPE_WEBHOOK_SECRET (assinatura
// do webhook sintético — mesma chave que a API usa para validar eventos).
const envText = readFileSync('/home/hk/projetos/nutriguard/apps/api/.env', 'utf8');
for (const line of envText.split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
const WH_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

const { PrismaClient } = requireFromApi('@prisma/client');
const StripeCtor = requireFromApi('stripe').default ?? requireFromApi('stripe');
const prisma = new PrismaClient();
const stripe = new StripeCtor('sk_test_smoke_only_signing');

const BASE = 'http://localhost:3001/api/v1';
const STAMP = Date.now();
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

async function api(method, path, { token, body, headers = {}, rawBody } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: rawBody !== undefined ? rawBody : body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, data, headers: res.headers };
}

const cleanupIds = {
  checklistId: null, inspectionId: null,
  seatsSubId: null, seatsCompanyId: null,
  refSubId: null, refSub2Id: null, refCompanyId: null, refCompany2Id: null,
  clickId: null, click2Id: null, affiliateId: null, affiliateCreatedByUs: false,
  eventIds: [],
  userIds: [],
  lawId: null, lawVerifiedAt: null,
};

// ─────────────────────────────────────────────────────────────────────
// PARTE A — CHECKLISTS (todos os tipos + alternativas editáveis)
// ─────────────────────────────────────────────────────────────────────
// Limpa sessões do usuário de teste ANTES do smoke (plano Free = 2 sessões)
const adminId0 = (await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' }, select: { id: true } }))?.id;
if (adminId0) await prisma.session.deleteMany({ where: { userId: adminId0 } });

const login = await api('POST', '/auth/login', { body: { email: 'admin@nutriguards.com.br', password: 'Admin@123' } });
ok('A1 login admin', login.status === 200 || login.status === 201, `status ${login.status}`);
const token = login.data?.accessToken ?? login.data?.token ?? login.data?.access_token;
ok('A1 token presente', !!token);
if (!token) { console.log('Abortando: sem token'); process.exit(1); }

const ALL_TYPES = ['YES_NO', 'MULTIPLE_CHOICE', 'SINGLE_CHOICE', 'TEXT', 'NUMERIC', 'PHOTO', 'FILE', 'DATE', 'TIME', 'RATING', 'GPS', 'SIGNATURE'];
const created = await api('POST', '/checklists', { token, body: {
  name: `Checklist Smoke ${STAMP}`,
  description: 'Cobre todos os tipos de pergunta + alternativas',
  category: 'Smoke',
  sections: [{
    title: 'Seção única',
    questions: ALL_TYPES.map((type, i) => {
      const q = { text: `Pergunta ${type}`, type, order: i, required: i % 3 !== 0 };
      if (type === 'MULTIPLE_CHOICE') q.options = ['Opção A', 'Opção B', 'Opção C'];
      if (type === 'SINGLE_CHOICE') q.options = ['Única 1', 'Única 2'];
      if (type === 'NUMERIC') { q.minValue = -10; q.maxValue = 60; }
      return q;
    }),
  }],
} });
ok('A2 criar checklist 201', created.status === 201, `status ${created.status}`);
cleanupIds.checklistId = created.data?.id;
const section = created.data?.sections?.[0];
const questions = section?.questions ?? [];
ok('A2 12 tipos de pergunta criados', questions.length === 12, `${questions.length} perguntas`);
ok('A2 MULTIPLE_CHOICE com alternativas', JSON.stringify(questions.find((q) => q.type === 'MULTIPLE_CHOICE')?.options) === JSON.stringify(['Opção A', 'Opção B', 'Opção C']));
ok('A2 SINGLE_CHOICE com alternativas', JSON.stringify(questions.find((q) => q.type === 'SINGLE_CHOICE')?.options) === JSON.stringify(['Única 1', 'Única 2']));
ok('A2 tipos sem alternativas não carregam options', questions.filter((q) => !['MULTIPLE_CHOICE', 'SINGLE_CHOICE'].includes(q.type)).every((q) => q.options === null || q.options === undefined));

const mcQ = questions.find((q) => q.type === 'MULTIPLE_CHOICE');
const txtQ = questions.find((q) => q.type === 'TEXT');

// Edição: texto + alternativas (adicionar/remover) no MESMO endpoint
const edited = await api('PATCH', `/checklists/${cleanupIds.checklistId}/sections/${section.id}/questions/${mcQ.id}`, {
  token, body: { text: 'Pergunta MULTIPLE_CHOICE (editada)', options: ['Opção A', 'Opção C', 'Opção D'] },
});
ok('A3 PATCH pergunta (texto + alternativas)', edited.status === 200, `status ${edited.status}`);
const editedText = await api('PATCH', `/checklists/${cleanupIds.checklistId}/sections/${section.id}/questions/${txtQ.id}`, {
  token, body: { text: 'Pergunta TEXT (editada)' },
});
ok('A3 PATCH texto de outro tipo', editedText.status === 200, `status ${editedText.status}`);

const reloaded = await api('GET', `/checklists/${cleanupIds.checklistId}`, { token });
const relMc = reloaded.data?.sections?.[0]?.questions?.find((q) => q.id === mcQ.id);
const relTxt = reloaded.data?.sections?.[0]?.questions?.find((q) => q.id === txtQ.id);
ok('A3 texto editado persistido', relMc?.text === 'Pergunta MULTIPLE_CHOICE (editada)', relMc?.text);
ok('A3 alternativas persistidas (removida B, adicionada D)', JSON.stringify(relMc?.options) === JSON.stringify(['Opção A', 'Opção C', 'Opção D']), JSON.stringify(relMc?.options));
ok('A3 texto TEXT editado persistido', relTxt?.text === 'Pergunta TEXT (editada)', relTxt?.text);

const published = await api('POST', `/checklists/${cleanupIds.checklistId}/publish`, { token });
ok('A4 publicar checklist', published.status === 200 || published.status === 201, `status ${published.status}`);

const inspection = await api('POST', '/inspections', { token, body: { title: `Inspeção Smoke ${STAMP}`, checklistId: cleanupIds.checklistId } });
ok('A5 criar inspeção com checklist', inspection.status === 201, `status ${inspection.status}`);
cleanupIds.inspectionId = inspection.data?.id;
ok('A5 inspeção SCHEDULED', inspection.data?.status === 'SCHEDULED', inspection.data?.status);

const started = await api('POST', `/inspections/${cleanupIds.inspectionId}/start`, { token });
ok('A6 iniciar inspeção', started.status === 200 || started.status === 201, `status ${started.status}`);

const byType = Object.fromEntries(questions.map((q) => [q.type, q]));
const answers = [
  { questionId: byType.YES_NO.id, booleanValue: true },
  { questionId: byType.MULTIPLE_CHOICE.id, value: 'Opção A|Opção D' },
  { questionId: byType.SINGLE_CHOICE.id, value: 'Única 1' },
  { questionId: byType.TEXT.id, value: 'Texto da resposta' },
  { questionId: byType.NUMERIC.id, numericValue: 42.5 },
  { questionId: byType.PHOTO.id, photos: ['ph-smoke-1'] },
  { questionId: byType.FILE.id, value: 'file-smoke-1' },
  { questionId: byType.DATE.id, value: '2026-11-05' },
  { questionId: byType.TIME.id, value: '14:30' },
  { questionId: byType.RATING.id, numericValue: 4 },
  { questionId: byType.GPS.id, gpsLat: -23.55, gpsLng: -46.63 },
  { questionId: byType.SIGNATURE.id, value: 'data:image/png;base64,smoke' },
];
const answered = await api('POST', `/inspections/${cleanupIds.inspectionId}/answers`, { token, body: { answers } });
ok('A7 enviar 12 respostas', answered.status === 201 || answered.status === 200, `status ${answered.status}`);
ok('A7 12 respostas gravadas', Array.isArray(answered.data) && answered.data.length === 12, `${answered.data?.length}`);

const inspDetail = await api('GET', `/inspections/${cleanupIds.inspectionId}`, { token });
const map = inspDetail.data?.answerMap ?? {};
ok('A8 resposta MULTIPLE_CHOICE persistida', map[byType.MULTIPLE_CHOICE.id]?.value === 'Opção A|Opção D', String(map[byType.MULTIPLE_CHOICE.id]?.value));
ok('A8 resposta NUMERIC persistida', map[byType.NUMERIC.id]?.numericValue === 42.5, String(map[byType.NUMERIC.id]?.numericValue));
ok('A8 resposta YES_NO persistida', map[byType.YES_NO.id]?.booleanValue === true, String(map[byType.YES_NO.id]?.booleanValue));
ok('A8 resposta GPS persistida', map[byType.GPS.id]?.gpsLat === -23.55 && map[byType.GPS.id]?.gpsLng === -46.63);
ok('A8 respostas visíveis durante a execução (answerMap)', Object.keys(map).length === 12, `${Object.keys(map).length}`);

const completed = await api('POST', `/inspections/${cleanupIds.inspectionId}/complete`, { token });
ok('A9 concluir inspeção', completed.status === 200 || completed.status === 201, `status ${completed.status}`);
ok('A9 status COMPLETED', completed.data?.status === 'COMPLETED', completed.data?.status);

// ─────────────────────────────────────────────────────────────────────
// PARTE B — ASSENTOS (T1): PRO com 5 usuários + 3 adicionais → +R$ 60
// ─────────────────────────────────────────────────────────────────────
const seatsOwnerEmail = `seats-owner-${STAMP}@example.com`;
const seatsReg = await api('POST', '/auth/register', { body: { email: seatsOwnerEmail, name: 'Dono Seats Smoke', password: 'Senha@123', companyName: `Empresa Seats ${STAMP}` } });
ok('B1 registrar dono (Free)', seatsReg.status === 201, `status ${seatsReg.status}`);
const seatsLogin = await api('POST', '/auth/login', { body: { email: seatsOwnerEmail, password: 'Senha@123' } });
const seatsToken = seatsLogin.data?.accessToken ?? seatsLogin.data?.token ?? seatsLogin.data?.access_token;
ok('B1 login do dono', !!seatsToken, `status ${seatsLogin.status}`);

const seatsSummary = await api('GET', '/payments/seats', { token: seatsToken });
ok('B2 resumo de assentos: Free incluído = 1', seatsSummary.data?.included === 1, `included=${seatsSummary.data?.included}`);
ok('B2 sem assinatura vigente', seatsSummary.data?.hasActiveSubscription === false, String(seatsSummary.data?.hasActiveSubscription));

const blockedUser = await api('POST', '/users', { token: seatsToken, body: { email: `seats-blocked-${STAMP}@example.com`, name: 'Bloqueado Seats', password: 'Senha@123', role: 'CONSULTANT' } });
ok('B3 2º usuário BLOQUEADO no Free (402)', blockedUser.status === 402, `status ${blockedUser.status}`);
ok('B3 código SEAT_REQUIRED no 402', blockedUser.data?.code === 'SEAT_REQUIRED', String(blockedUser.data?.code));

// Plano PRO (5 usuários) em modo TRIALING, sem stripeSubscriptionId para NÃO
// chamar o Stripe (cobrança real = dependência externa documentada): com
// assinatura vigente não há teto — o excedente vira assento de R$ 20/mês.
const seatsOwnerDb = await prisma.user.findUnique({ where: { email: seatsOwnerEmail } });
cleanupIds.seatsCompanyId = seatsOwnerDb?.companyId;
cleanupIds.userIds.push(seatsOwnerDb?.id);
const proPlan = await prisma.plan.findUnique({ where: { slug: 'pro' } });
const seatsSub = await prisma.subscription.create({
  data: {
    companyId: cleanupIds.seatsCompanyId,
    planId: proPlan.id,
    status: 'TRIALING',
    billingCycle: 'MONTHLY',
    stripeSubscriptionId: null,
    seatsQuantity: 0,
  },
});
cleanupIds.seatsSubId = seatsSub.id;
ok('B4 assinatura TRIALING (PRO) semeada sem Stripe', !!seatsSub.id);

// 7 usuários adicionais → 8 ativos no total (5 incluídos + 3 excedentes)
let createdUsers = 0;
for (let i = 1; i <= 7; i++) {
  const res = await api('POST', '/users', { token: seatsToken, body: { email: `seats-member-${i}-${STAMP}@example.com`, name: `Membro ${i} Seats`, password: 'Senha@123', role: 'CONSULTANT' } });
  if (res.status === 201) { createdUsers++; cleanupIds.userIds.push(res.data?.id); }
}
ok('B5 7 usuários adicionais criados com assinatura vigente (sem teto)', createdUsers === 7, `${createdUsers} criados`);

const seatsSummaryAfter = await api('GET', '/payments/seats', { token: seatsToken });
const pr = seatsSummaryAfter.data?.pricing ?? {};
ok('B6 T1: incluídos do PRO = 5 e ativos = 8', seatsSummaryAfter.data?.included === 5 && seatsSummaryAfter.data?.activeUsers === 8, `included=${seatsSummaryAfter.data?.included} ativos=${seatsSummaryAfter.data?.activeUsers}`);
ok('B6 T1: 3 adicionais detectados automaticamente', seatsSummaryAfter.data?.extraUsers === 3, `extraUsers=${seatsSummaryAfter.data?.extraUsers}`);
ok('B6 T1: valor por adicional = R$ 20,00/mês', pr.monthlyUnit === 20, `monthlyUnit=${pr.monthlyUnit}`);
ok('B6 T1: total mensal dos adicionais = R$ 60,00', pr.seatsMonthlyTotal === 60, `seatsMonthlyTotal=${pr.seatsMonthlyTotal}`);
ok('B6 T1: plano = R$ 129,00/mês', pr.planMonthlyPrice === 129, `planMonthlyPrice=${pr.planMonthlyPrice}`);
ok('B6 T1: total da assinatura (plano + extras) = R$ 189,00/mês', pr.monthlyTotal === 189, `monthlyTotal=${pr.monthlyTotal}`);

// Remover 1 usuário (desativar) → cobrança ajustada: 2 adicionais = R$ 40
const removed = cleanupIds.userIds[2]; // um dos membros criados
const deact = await api('PATCH', `/users/${removed}`, { token: seatsToken, body: { status: 'INACTIVE' } });
ok('B7 desativar 1 usuário', deact.status === 200, `status ${deact.status}`);
const seatsSummary2 = await api('GET', '/payments/seats', { token: seatsToken });
ok('B7 T1: remover 1 → 2 adicionais (ajustado)', seatsSummary2.data?.extraUsers === 2 && seatsSummary2.data?.activeUsers === 7, `extraUsers=${seatsSummary2.data?.extraUsers} ativos=${seatsSummary2.data?.activeUsers}`);
ok('B7 T1: total mensal dos adicionais ajustado para R$ 40,00', seatsSummary2.data?.pricing?.seatsMonthlyTotal === 40, `seatsMonthlyTotal=${seatsSummary2.data?.pricing?.seatsMonthlyTotal}`);
ok('B7 T1: total da assinatura ajustado para R$ 169,00/mês', seatsSummary2.data?.pricing?.monthlyTotal === 169, `monthlyTotal=${seatsSummary2.data?.pricing?.monthlyTotal}`);

// Reativar → volta a ocupar o slot e a cobrança sobe de novo
const react = await api('PATCH', `/users/${removed}`, { token: seatsToken, body: { status: 'ACTIVE' } });
ok('B8 reativar usuário', react.status === 200, `status ${react.status}`);
const seatsSummary3 = await api('GET', '/payments/seats', { token: seatsToken });
ok('B8 reativar → 3 adicionais e R$ 60,00 de novo', seatsSummary3.data?.extraUsers === 3 && seatsSummary3.data?.pricing?.seatsMonthlyTotal === 60 && seatsSummary3.data?.pricing?.monthlyTotal === 189, `extraUsers=${seatsSummary3.data?.extraUsers} total=${seatsSummary3.data?.pricing?.monthlyTotal}`);

// ─────────────────────────────────────────────────────────────────────
// PARTE C — AFILIADOS (T2): cadastro → compra → 37 dias → liberação
// ─────────────────────────────────────────────────────────────────────
const adminId = (await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' }, select: { id: true } })).id;
const preExisting = await prisma.affiliate.findUnique({ where: { userId: adminId } });

const dash1 = await api('GET', '/affiliates/dashboard', { token });
ok('C1 dashboard do afiliado 200', dash1.status === 200, `status ${dash1.status}`);
const code = dash1.data?.code;
ok('C1 afiliado auto-criado APROVADO com código', !!code && dash1.data?.status === 'APPROVED', code);
if (!preExisting) { cleanupIds.affiliateCreatedByUs = true; cleanupIds.affiliateId = dash1.data?.id; }
// Baseline do saldo ANTES do fluxo (o smoke só avalia deltas)
const affBase = await prisma.affiliate.findUnique({ where: { userId: adminId } });
const baseBalance = affBase?.balance ?? 0;
const baseEarned = affBase?.totalEarned ?? 0;

const click = await api('GET', `/affiliates/click/${code}`, { headers: { 'user-agent': 'smoke/1.0' } });
const clickId = click.data?.clickId;
ok('C2 clique rastreado (clickId)', click.status === 200 && !!clickId, `status ${click.status}`);
cleanupIds.clickId = clickId;
const setCookies = (click.headers.getSetCookie?.() ?? [click.headers.get('set-cookie')].filter(Boolean)).join('; ');
ok('C2 cookie aff_ref gravado (30 dias)', /aff_ref=/.test(setCookies) && /Max-Age=2592000|Expires=/.test(setCookies), setCookies.slice(0, 80));
ok('C2 cookie aff_ref_click gravado', /aff_ref_click=/.test(setCookies));

const refEmail = `ref-user-${STAMP}@example.com`;
const refReg = await api('POST', '/auth/register', {
  headers: { cookie: `aff_ref=${code}; aff_ref_click=${clickId}` },
  body: { email: refEmail, name: 'Indicado Smoke', password: 'Senha@123', companyName: `Empresa Ref ${STAMP}` },
});
ok('C3 cadastro do indicado (com cookies) 201', refReg.status === 201, `status ${refReg.status}`);

const referred = await prisma.user.findUnique({ where: { email: refEmail }, select: { id: true, referredByCode: true, referredByClickId: true, companyId: true } });
cleanupIds.refCompanyId = referred?.companyId;
cleanupIds.userIds.push(referred?.id);
ok('C4 vínculo de indicação gravado no banco', referred?.referredByCode === code, String(referred?.referredByCode));
ok('C4 clique de origem vinculado', referred?.referredByClickId === clickId, String(referred?.referredByClickId));

// Só o cadastro NÃO gera comissão nem conversão
const dashAfterReg = await api('GET', '/affiliates/dashboard', { token });
const convsAfterReg = await prisma.affiliateConversion.count({ where: { affiliateId: dash1.data?.id } });
const affBalance0 = (await prisma.affiliate.findUnique({ where: { userId: adminId } }))?.balance ?? 0;
ok('C5 painel lista o cliente indicado', (dashAfterReg.data?.referredUsers ?? []).some((u) => u.email === refEmail), `${dashAfterReg.data?.referredUsers?.length} indicados`);
ok('C5 SEM comissão/conversão apenas pelo cadastro', convsAfterReg === 0 && affBalance0 === baseBalance, `conversões=${convsAfterReg} saldo=${affBalance0}`);

// Assinatura do indicado (com stripeSubscriptionId — exigido pelo webhook)
const refSub = await prisma.subscription.create({
  data: {
    companyId: cleanupIds.refCompanyId,
    planId: proPlan.id,
    status: 'TRIALING',
    billingCycle: 'MONTHLY',
    stripeSubscriptionId: `sub_smoke_${STAMP}`,
    seatsQuantity: 0,
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  },
});
cleanupIds.refSubId = refSub.id;
ok('C6 assinatura do indicado semeada', !!refSub.id);

// Webhook invoice.paid sintético, ASSINADO com o whsec local — mesmo código
// de verificação que a API usa (stripe.webhooks.constructEvent).
const stripeSubId = `sub_smoke_${STAMP}`;
const buildInvoice = (subId, id, number, amountPaid, lines, billingReason) => ({
  id, object: 'invoice', subscription: subId, number,
  currency: 'brl', amount_due: amountPaid, amount_paid: amountPaid, total: amountPaid,
  status: 'paid', billing_reason: billingReason,
  due_date: Math.floor(Date.now() / 1000),
  hosted_invoice_url: `https://pay.stripe.com/invoice/${id}/test`,
  payment_settings: { payment_method_types: ['card'] },
  lines: { data: lines },
});
const seatLine = { description: 'Assento extra', quantity: 1, amount: 2000, price: { id: 'price_seat_smoke', unit_amount: 2000, metadata: { kind: 'seat' } } };
const planLine = { description: 'Plano PRO — NutriGuards', quantity: 1, amount: 9990, price: { id: 'price_plan_smoke', unit_amount: 9990, metadata: {} } };
const evtId1 = `evt_smoke_${STAMP}`;
const event1 = { id: evtId1, object: 'event', type: 'invoice.paid', api_version: '2025-01-27.acacia', data: { object: buildInvoice(`sub_smoke_${STAMP}`, `in_smoke_${STAMP}`, `INV-SMOKE-${STAMP}`, 11990, [planLine, seatLine], 'subscription_create') } };
cleanupIds.eventIds.push(evtId1);
const payload1 = JSON.stringify(event1);
const sig1 = stripe.webhooks.generateTestHeaderString({ payload: payload1, secret: WH_SECRET });
const wh1 = await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig1 }, rawBody: payload1 });
ok('C7 webhook invoice.paid assinado aceito', wh1.status === 200 && wh1.data?.received === true, `status ${wh1.status} ${JSON.stringify(wh1.data)}`);

const invoice1 = await prisma.invoice.findFirst({ where: { stripeInvoiceId: `in_smoke_${STAMP}` } });
ok('C8 fatura local PAID com valor real', invoice1?.status === 'PAID' && invoice1?.amount === 119.9, `status=${invoice1?.status} amount=${invoice1?.amount}`);
const bd1 = invoice1?.breakdown ?? {};
ok('C8 breakdown: plano R$ 99,90', bd1?.planAmount === 99.9, String(bd1?.planAmount));
ok('C8 breakdown: 1 assento a R$ 20,00', bd1?.seatsQuantity === 1 && bd1?.seatsAmount === 20 && bd1?.seatUnitPrice === 20, JSON.stringify({ q: bd1?.seatsQuantity, a: bd1?.seatsAmount, u: bd1?.seatUnitPrice }));
ok('C8 breakdown: 2 itens (plano + assento)', (bd1?.items ?? []).length === 2 && bd1?.items?.some((i) => i.kind === 'seat') && bd1?.items?.some((i) => i.kind === 'plan'));

// 1º pagamento → conversão PENDENTE (aguardando 37 dias), saldo ainda 0
const conv1 = await prisma.affiliateConversion.findFirst({ where: { subscriptionId: cleanupIds.refSubId } });
const now = Date.now();
const dueIn = conv1?.releaseDueAt ? new Date(conv1.releaseDueAt).getTime() - now : -1;
ok('C9 conversão criada em status PENDING (aguardando 37 dias)', !!conv1 && conv1.status === 'pending', conv1?.status);
ok('C9 comissão de 10% (R$ 11,99) registrada como aguardando', conv1?.commission === 11.99 && conv1?.commissionRate === 10, `commission=${conv1?.commission}`);
ok('C9 firstPaidAt gravado (data do 1º pagamento)', !!conv1?.firstPaidAt, String(conv1?.firstPaidAt));
ok('C9 releaseDueAt = 1º pagamento + 37 dias', dueIn > 36.9 * 86400000 && dueIn < 37.1 * 86400000, `falta(mín)=${(dueIn / 86400000).toFixed(1)}d`);
ok('C9 conversão ligada ao clique original', conv1?.clickId === clickId, String(conv1?.clickId));
const affAfter1 = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C9 saldo do afiliado permanece inalterado durante os 37 dias', affAfter1?.balance === baseBalance && affAfter1?.totalEarned === baseEarned, `balance=${affAfter1?.balance} earned=${affAfter1?.totalEarned}`);

// Reenvio do MESMO evento (Stripe retry): dedup por stripeEventId
const wh2 = await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig1 }, rawBody: payload1 });
ok('C10 reenvio do mesmo evento → duplicate', wh2.status === 200 && wh2.data?.received === true && wh2.data?.duplicate === true, JSON.stringify(wh2.data));
const convCount1 = await prisma.affiliateConversion.count({ where: { subscriptionId: cleanupIds.refSubId } });
ok('C10 reenvio NÃO duplica conversão', convCount1 === 1, `conversões=${convCount1}`);

// RENOVAÇÃO (segundo invoice.paid): fatura nova, mas comissão NÃO duplica
const evtId2 = `evt_smoke_${STAMP}_cycle`;
cleanupIds.eventIds.push(evtId2);
const event2 = { id: evtId2, object: 'event', type: 'invoice.paid', api_version: '2025-01-27.acacia', data: { object: buildInvoice(`sub_smoke_${STAMP}`, `in_smoke_${STAMP}_2`, `INV-SMOKE-${STAMP}-2`, 9990, [planLine], 'subscription_cycle') } };
const payload2 = JSON.stringify(event2);
const sig2 = stripe.webhooks.generateTestHeaderString({ payload: payload2, secret: WH_SECRET });
const wh3 = await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig2 }, rawBody: payload2 });
ok('C11 segundo invoice.paid processado', wh3.status === 200 && wh3.data?.received === true, `status ${wh3.status}`);
const invoice2 = await prisma.invoice.findFirst({ where: { stripeInvoiceId: `in_smoke_${STAMP}_2` } });
ok('C11 segunda fatura PAID com breakdown sem assento', invoice2?.status === 'PAID' && invoice2?.breakdown?.seatsQuantity === 0 && invoice2?.breakdown?.planAmount === 99.9, JSON.stringify(invoice2?.breakdown));
const convCount2 = await prisma.affiliateConversion.count({ where: { subscriptionId: cleanupIds.refSubId } });
const affAfter3 = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C11 renovação NÃO duplica comissão (uma por assinatura, ainda pendente)', convCount2 === 1 && affAfter3?.balance === baseBalance && conv1.status === 'pending', `conversões=${convCount2} balance=${affAfter3?.balance}`);

// ── Simulação pós-37 dias → liberação + crédito + notificação ──────────
await prisma.affiliateConversion.updateMany({
  where: { id: conv1.id },
  data: { releaseDueAt: new Date(Date.now() - 60 * 1000) }, // 37 dias "já passaram"
});
const release = await api('POST', '/affiliates/admin/process-releases', { token });
ok('C12 process-releases libera a comissão vencida', release.status === 201 && release.data?.released === 1, `status ${release.status} released=${release.data?.released}`);
const conv1Rel = await prisma.affiliateConversion.findUnique({ where: { id: conv1.id } });
ok('C12 conversão agora RELEASED com releasedAt', conv1Rel?.status === 'released' && !!conv1Rel?.releasedAt, `status=${conv1Rel?.status}`);
const affAfterRel = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C12 saldo creditado R$ 11,99 (após os 37 dias)', Math.round((affAfterRel?.balance - baseBalance) * 100) === 1199 && Math.round((affAfterRel?.totalEarned - baseEarned) * 100) === 1199, `balance=${affAfterRel?.balance} earned=${affAfterRel?.totalEarned}`);
const notif = await prisma.notification.findFirst({ where: { dedupKey: `affiliate-release:${conv1.id}` } });
ok('C12 notificação de comissão liberada criada (dedup)', !!notif && notif.type === 'AFFILIATE_COMMISSION_RELEASED', notif ? `emailSent=${notif.emailSent}` : 'nenhuma');
const dashAfterRel = await api('GET', '/affiliates/dashboard', { token });
ok('C12 painel mostra 1 liberada e R$ 11,99 liberados', (dashAfterRel.data?.stats?.commissionsReleased ?? 0) >= 1 && (dashAfterRel.data?.stats?.releasedAmount ?? 0) >= 11.99, JSON.stringify(dashAfterRel.data?.stats));

// Re-execução idempotente: não credita duas vezes
const release2 = await api('POST', '/affiliates/admin/process-releases', { token });
const affAfterRel2 = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C13 re-execução libera 0 e não dobra saldo', release2.status === 201 && release2.data?.released === 0 && Math.round((affAfterRel2?.balance - baseBalance) * 100) === 1199, `released=${release2.data?.released} balance=${affAfterRel2?.balance}`);

// ── Cancelamento durante os 37 dias CANCELA a comissão pendente ───────
const click2 = await api('GET', `/affiliates/click/${code}`, { headers: { 'user-agent': 'smoke/1.0' } });
const click2Id = click2.data?.clickId;
cleanupIds.click2Id = click2Id;
const ref2Email = `ref-user2-${STAMP}@example.com`;
const ref2Reg = await api('POST', '/auth/register', {
  headers: { cookie: `aff_ref=${code}; aff_ref_click=${click2Id}` },
  body: { email: ref2Email, name: 'Indicado 2 Smoke', password: 'Senha@123', companyName: `Empresa Ref2 ${STAMP}` },
});
ok('C14 2º indicado cadastrado', ref2Reg.status === 201, `status ${ref2Reg.status}`);
const referred2 = await prisma.user.findUnique({ where: { email: ref2Email }, select: { companyId: true, id: true } });
cleanupIds.refCompany2Id = referred2?.companyId;
cleanupIds.userIds.push(referred2?.id);
const refSub2 = await prisma.subscription.create({
  data: {
    companyId: cleanupIds.refCompany2Id,
    planId: proPlan.id,
    status: 'TRIALING',
    billingCycle: 'MONTHLY',
    stripeSubscriptionId: `sub_smoke2_${STAMP}`,
    seatsQuantity: 0,
  },
});
cleanupIds.refSub2Id = refSub2.id;

const evtId3 = `evt_smoke_${STAMP}_ref2`;
cleanupIds.eventIds.push(evtId3);
const event3 = { id: evtId3, object: 'event', type: 'invoice.paid', api_version: '2025-01-27.acacia', data: { object: buildInvoice(`sub_smoke2_${STAMP}`, `in_smoke_${STAMP}_r2`, `INV-SMOKE-${STAMP}-R2`, 9990, [planLine], 'subscription_create') } };
const payload3 = JSON.stringify(event3);
const sig3 = stripe.webhooks.generateTestHeaderString({ payload: payload3, secret: WH_SECRET });
await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig3 }, rawBody: payload3 });
const conv2 = await prisma.affiliateConversion.findFirst({ where: { subscriptionId: refSub2.id } });
ok('C14 2ª conversão pendente (aguardando 37 dias)', conv2?.status === 'pending', conv2?.status);

// Assinatura DELETADA no Stripe dentro do período de espera → comissão CANCELADA
const evtId4 = `evt_smoke_${STAMP}_subdel`;
cleanupIds.eventIds.push(evtId4);
const event4 = { id: evtId4, object: 'event', type: 'customer.subscription.deleted', api_version: '2025-01-27.acacia', data: { object: { id: `sub_smoke2_${STAMP}`, status: 'canceled', customer: 'cus_smoke' } } };
const payload4 = JSON.stringify(event4);
const sig4 = stripe.webhooks.generateTestHeaderString({ payload: payload4, secret: WH_SECRET });
const wh4 = await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig4 }, rawBody: payload4 });
ok('C15 subscription.deleted aceito', wh4.status === 200 && wh4.data?.received === true, `status ${wh4.status}`);
const conv2After = await prisma.affiliateConversion.findUnique({ where: { id: conv2.id } });
const affAfterCancel = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C15 comissão pendente CANCELADA com motivo', conv2After?.status === 'cancelled' && conv2After?.cancelledReason === 'assinatura cancelada', `status=${conv2After?.status} motivo=${conv2After?.cancelledReason}`);
ok('C15 saldo não é afetado pelo cancelamento', Math.round((affAfterCancel?.balance - baseBalance) * 100) === 1199, `balance=${affAfterCancel?.balance}`);
const dashAfterCancel = await api('GET', '/affiliates/dashboard', { token });
ok('C15 painel mostra 1 cancelada', (dashAfterCancel.data?.stats?.commissionsCancelled ?? 0) >= 1, JSON.stringify(dashAfterCancel.data?.stats));

// Transparência na área de assinatura do cliente indicado (HTTP)
const refLogin = await api('POST', '/auth/login', { body: { email: refEmail, password: 'Senha@123' } });
const refToken = refLogin.data?.accessToken ?? refLogin.data?.token ?? refLogin.data?.access_token;
const invoices = await api('GET', '/subscriptions/invoices', { token: refToken });
const myInvoice = (invoices.data ?? []).find((inv) => inv.number === `INV-SMOKE-${STAMP}`);
ok('C16 fatura visível na área do cliente', !!myInvoice, `status ${invoices.status}`);
ok('C16 breakdown exposto na fatura (plano + assento)', (myInvoice?.breakdown?.items ?? []).length === 2 && myInvoice?.breakdown?.seatsQuantity === 1 && myInvoice?.breakdown?.seatsAmount === 20, JSON.stringify(myInvoice?.breakdown));

// ─────────────────────────────────────────────────────────────────────
// PARTE D — ABAS POR PLANO (T3): qualquer plano ativo = acesso completo
// ─────────────────────────────────────────────────────────────────────
const startPlan = await prisma.plan.findUnique({ where: { slug: 'start' } });
const bizPlan = await prisma.plan.findUnique({ where: { slug: 'business' } });
const entPlan = await prisma.plan.findUnique({ where: { slug: 'enterprise' } });

// A assinatura do dono Seats vira ACTIVE e alterna entre os planos
await prisma.subscription.update({ where: { id: seatsSub.id }, data: { status: 'ACTIVE', planId: startPlan.id } });

const me1 = await api('GET', '/auth/me', { token: seatsToken });
ok('D1 START ativo → users = 1 (limite original do plano)', me1.data?.plan?.features?.users === 1 && me1.data?.plan?.slug === 'start', `users=${me1.data?.plan?.features?.users} slug=${me1.data?.plan?.slug}`);
ok('D1 START ativo → TODAS as abas liberadas (clients -1, patients -1, financial true)', me1.data?.plan?.features?.clients === -1 && me1.data?.plan?.features?.patients === -1 && me1.data?.plan?.features?.financial === true, JSON.stringify({ c: me1.data?.plan?.features?.clients, p: me1.data?.plan?.features?.patients, f: me1.data?.plan?.features?.financial }));

await prisma.subscription.update({ where: { id: seatsSub.id }, data: { planId: proPlan.id } });
const me2 = await api('GET', '/auth/me', { token: seatsToken });
ok('D2 PRO ativo → users = 5 + todas as abas', me2.data?.plan?.features?.users === 5 && me2.data?.plan?.features?.checklists === -1 && me2.data?.plan?.features?.signature === true && me2.data?.plan?.features?.api === true, `users=${me2.data?.plan?.features?.users}`);

await prisma.subscription.update({ where: { id: seatsSub.id }, data: { planId: bizPlan.id } });
const me3 = await api('GET', '/auth/me', { token: seatsToken });
ok('D3 BUSINESS ativo → users = 20 + todas as abas', me3.data?.plan?.features?.users === 20 && me3.data?.plan?.features?.training === true && me3.data?.plan?.features?.whiteLabel === true, `users=${me3.data?.plan?.features?.users}`);

await prisma.subscription.update({ where: { id: seatsSub.id }, data: { planId: entPlan.id } });
const me4 = await api('GET', '/auth/me', { token: seatsToken });
ok('D4 ENTERPRISE ativo → users ilimitados (-1) + todas as abas', me4.data?.plan?.features?.users === -1 && me4.data?.plan?.features?.whatsapp === true, `users=${me4.data?.plan?.features?.users}`);

// Pacientes: permitido com plano ativo, bloqueado sem assinatura vigente
await prisma.subscription.update({ where: { id: seatsSub.id }, data: { planId: proPlan.id } });
const patCreate = await api('POST', '/patients', { token: seatsToken, body: { name: `Paciente T3 ${STAMP}` } });
ok('D5 pacientes PERMITIDO com plano ativo', patCreate.status === 201, `status ${patCreate.status}`);

await prisma.subscription.update({ where: { id: seatsSub.id }, data: { status: 'CANCELLED' } });
const me5 = await api('GET', '/auth/me', { token: seatsToken });
ok('D6 assinatura cancelada → plano volta a null (Free)', me5.data?.plan === null, `plan=${JSON.stringify(me5.data?.plan)}`);
const patBlocked = await api('POST', '/patients', { token: seatsToken, body: { name: `Paciente Bloqueado ${STAMP}` } });
ok('D6 pacientes BLOQUEADO sem assinatura vigente', patBlocked.status === 402 || patBlocked.status === 403, `status ${patBlocked.status}`);

// ─────────────────────────────────────────────────────────────────────
// PARTE E — LEIS (T4): busca, filtros, status, sucessoras e fontes oficiais
// ─────────────────────────────────────────────────────────────────────
// O item LEIS da sidebar não tem feature flag nem paidOnly — qualquer usuário
// autenticado vê a aba. Aqui validamos a API completa, inclusive com o usuário
// do Seats que terminou a Parte D com a assinatura CANCELLED (plano Free):
// o acesso às leis NÃO pode depender de plano ativo.

const lawsList = await api('GET', '/laws', { token: seatsToken });
ok('E1 GET /laws com token (usuário Free) → 200 com as 26 normas semeadas', lawsList.status === 200 && lawsList.data?.total === 26, `status ${lawsList.status} total=${lawsList.data?.total}`);
ok('E1 itens têm número/título/órgão/categoria/status e fonte oficial (url ou pdf)', lawsList.data?.items?.length === 26 && lawsList.data.items.every((l) => l.number && l.title && l.organ && l.category && l.status && (l.officialUrl || l.officialPdfUrl)), `${lawsList.data?.items?.length} itens`);
const lawsDates = lawsList.data?.items ?? [];
ok('E1 ordenação padrão = mais recentes primeiro', lawsDates.length > 1 && new Date(lawsDates[0].publishDate) >= new Date(lawsDates[lawsDates.length - 1].publishDate), `${lawsDates[0]?.number} … ${lawsDates.at(-1)?.number}`);

const lawsMeta = await api('GET', '/laws/meta', { token: seatsToken });
ok('E2 GET /laws/meta → 8 categorias + órgãos e anos para os filtros', lawsMeta.status === 200 && lawsMeta.data?.categories?.length === 8 && (lawsMeta.data?.organs?.length ?? 0) >= 4 && (lawsMeta.data?.years?.length ?? 0) >= 5, `categorias=${lawsMeta.data?.categories?.length} orgaos=${lawsMeta.data?.organs?.length} anos=${lawsMeta.data?.years?.length}`);

const lawsSearch = await api('GET', '/laws?search=potabilidade', { token: seatsToken });
ok('E3 busca "potabilidade" → Portaria 888/2021 nos resultados', lawsSearch.status === 200 && lawsSearch.data?.items?.some((l) => (l.number ?? '').includes('888')), `status ${lawsSearch.status} total=${lawsSearch.data?.total}`);

const lawsCat = await api('GET', '/laws?category=rotulagem-alimentos', { token: seatsToken });
ok('E4 filtro por categoria → só rotulagem de alimentos', lawsCat.status === 200 && lawsCat.data?.items?.length > 0 && lawsCat.data.items.every((l) => l.category === 'rotulagem-alimentos'), `total=${lawsCat.data?.total}`);

const lawsYear = await api('GET', '/laws?year=2022', { token: seatsToken });
ok('E5 filtro por ano 2022 → só normas de 2022', lawsYear.status === 200 && lawsYear.data?.items?.length > 0 && lawsYear.data.items.every((l) => (l.publishDate ?? '').startsWith('2022')), `total=${lawsYear.data?.total}`);

const lawsRev = await api('GET', '/laws?status=revogada', { token: seatsToken });
ok('E6 status=revogada → 7 normas, todas com sucessora (replacedBy)', lawsRev.status === 200 && lawsRev.data?.total === 7 && lawsRev.data.items.every((l) => l.status === 'revogada' && !!l.replacedBy), `total=${lawsRev.data?.total}`);
const revogadaEx = lawsRev.data?.items?.find((l) => (l.number ?? '').includes('60/2019'));
ok('E6 IN 60/2019 revogada aponta sucessora IN 161/2022', !!revogadaEx && (revogadaEx.replacedBy?.number ?? '').includes('161'), revogadaEx ? `→ ${revogadaEx.replacedBy?.number}` : 'não encontrada');

const lawDetailId = lawsList.data?.items?.find((l) => (l.number ?? '').includes('216'))?.id;
const lawDetail = await api('GET', `/laws/${lawDetailId}`, { token: seatsToken });
ok('E7 GET /laws/:id → detalhe completo (RDC 216/2004) com objetivo, requisitos e fonte', lawDetail.status === 200 && !!lawDetail.data?.objective && lawDetail.data?.keyRequirements?.length > 0 && !!lawDetail.data?.officialUrl, `requisitos=${lawDetail.data?.keyRequirements?.length}`);
cleanupIds.lawId = lawDetailId;

// Edição admin (estrutura para atualizações periódicas): atualiza
// lastVerifiedAt e REVERTE na limpeza — nenhuma alteração permanente.
const verifiedBefore = await prisma.law.findUnique({ where: { id: lawDetailId }, select: { lastVerifiedAt: true } });
cleanupIds.lawVerifiedAt = verifiedBefore?.lastVerifiedAt;
const patchLaw = await api('PATCH', `/laws/${lawDetailId}`, { token, body: { lastVerifiedAt: new Date().toISOString() } });
ok('E8 PATCH /laws/:id como admin → 200 e lastVerifiedAt atualizado', patchLaw.status === 200 && !!patchLaw.data?.lastVerifiedAt, `status ${patchLaw.status}`);

const noToken = await api('GET', '/laws', {});
ok('E9 GET /laws SEM token → 401', noToken.status === 401, `status ${noToken.status}`);

// ─────────────────────────────────────────────────────────────────────
// LIMPEZA (registros criados pelo smoke, via Prisma)
// ─────────────────────────────────────────────────────────────────────
try {
  await prisma.$transaction([
    prisma.webhookEvent.deleteMany({ where: { stripeEventId: { in: cleanupIds.eventIds } } }),
    prisma.notification.deleteMany({ where: { userId: adminId, dedupKey: { startsWith: 'affiliate-release:' } } }),
    prisma.affiliateConversion.deleteMany({ where: { subscriptionId: { in: [cleanupIds.refSubId, cleanupIds.refSub2Id].filter(Boolean) } } }),
    ...(cleanupIds.refSubId ? [
      prisma.payment.deleteMany({ where: { subscriptionId: cleanupIds.refSubId } }),
      prisma.invoice.deleteMany({ where: { subscriptionId: cleanupIds.refSubId } }),
      prisma.subscription.deleteMany({ where: { id: cleanupIds.refSubId } }),
    ] : []),
    ...(cleanupIds.refSub2Id ? [
      prisma.payment.deleteMany({ where: { subscriptionId: cleanupIds.refSub2Id } }),
      prisma.invoice.deleteMany({ where: { subscriptionId: cleanupIds.refSub2Id } }),
      prisma.subscription.deleteMany({ where: { id: cleanupIds.refSub2Id } }),
    ] : []),
    ...(cleanupIds.refCompanyId ? [
      prisma.user.deleteMany({ where: { companyId: cleanupIds.refCompanyId } }),
      prisma.company.deleteMany({ where: { id: cleanupIds.refCompanyId } }),
    ] : []),
    ...(cleanupIds.refCompany2Id ? [
      prisma.user.deleteMany({ where: { companyId: cleanupIds.refCompany2Id } }),
      prisma.company.deleteMany({ where: { id: cleanupIds.refCompany2Id } }),
    ] : []),
    ...(cleanupIds.seatsSubId ? [prisma.subscription.deleteMany({ where: { id: cleanupIds.seatsSubId } })] : []),
    ...(cleanupIds.seatsCompanyId ? [
      prisma.user.deleteMany({ where: { companyId: cleanupIds.seatsCompanyId } }),
      prisma.company.deleteMany({ where: { id: cleanupIds.seatsCompanyId } }),
    ] : []),
    ...(cleanupIds.userIds.filter(Boolean).length
      ? [prisma.session.deleteMany({ where: { userId: { in: cleanupIds.userIds.filter(Boolean) } } })]
      : []),
    // sessão do admin criada pelo smoke (evita acumular até o limite do plano)
    ...(adminId ? [prisma.session.deleteMany({ where: { userId: adminId } })] : []),
    ...(cleanupIds.inspectionId ? [prisma.inspection.deleteMany({ where: { id: cleanupIds.inspectionId } })] : []),
    ...(cleanupIds.checklistId ? [prisma.checklist.deleteMany({ where: { id: cleanupIds.checklistId } })] : []),
    ...(cleanupIds.clickId ? [prisma.affiliateClick.deleteMany({ where: { id: cleanupIds.clickId } })] : []),
    ...(cleanupIds.click2Id ? [prisma.affiliateClick.deleteMany({ where: { id: cleanupIds.click2Id } })] : []),
    ...(cleanupIds.affiliateCreatedByUs && cleanupIds.affiliateId ? [prisma.affiliate.deleteMany({ where: { id: cleanupIds.affiliateId } })] : []),
    // reverte o lastVerifiedAt alterado no teste E8 (nenhuma mudança permanente)
    ...(cleanupIds.lawId ? [prisma.law.update({ where: { id: cleanupIds.lawId }, data: { lastVerifiedAt: cleanupIds.lawVerifiedAt } })] : []),
    // devolve o saldo do afiliado (admin) ao valor pré-smoke — o crédito de
    // comissão liberado no teste é revertido para o banco ficar como estava
    ...(typeof baseBalance === 'number'
      ? [prisma.affiliate.update({ where: { userId: adminId }, data: { balance: baseBalance, totalEarned: baseEarned } })]
      : []),
  ]);
  ok('limpeza dos registros', true);
} catch (e) {
  ok('limpeza dos registros', false, e?.message);
} finally {
  await prisma.$disconnect();
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
