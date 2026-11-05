// Smoke test HTTP — melhorias desta fase:
//
//  A) Checklists: criação com TODOS os tipos de pergunta + alternativas de
//     múltipla/escolha única, edição de texto/alternativas (PATCH), execução
//     de inspeção com respostas persistidas (answerMap) e conclusão.
//  B) Assentos: Free bloqueia o 2º usuário (402 SEAT_REQUIRED); com
//     assinatura vigente não há teto (regra nova de usuários ilimitados,
//     excedente vira assento de R$20/mês — cobrança real no Stripe é
//     dependência externa documentada, aqui validada a regra de acesso).
//  C) Afiliados: clique → cookies de atribuição (30 dias) → cadastro com o
//     vínculo gravado no banco → webhook invoice.paid ASSINADO (sintético,
//     whsec local) → fatura com breakdown (plano + assento) + comissão de
//     10% (R$ 11,99 sobre R$ 119,90) → reenvio do MESMO evento NÃO duplica
//     (dedup) e um SEGUNDO evento da mesma assinatura não dobra a comissão.
//
// Uso (API local rodando em 3001 + seed aplicado):
//   node scripts/smoke-features.mjs
// Requisitos: admin do seed (admin@nutriguards.com.br / Admin@123) e
// apps/api/.env com DATABASE_URL + STRIPE_WEBHOOK_SECRET. Limpa os registros
// criados ao final.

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
  refSubId: null, refCompanyId: null,
  clickId: null, affiliateId: null, affiliateCreatedByUs: false,
  eventIds: [],
};

// ─────────────────────────────────────────────────────────────────────
// PARTE A — CHECKLISTS (todos os tipos + alternativas editáveis)
// ─────────────────────────────────────────────────────────────────────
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
// PARTE B — ASSENTOS (Free bloqueia; assinatura vigente libera)
// ─────────────────────────────────────────────────────────────────────
const seatsOwnerEmail = `seats-owner-${STAMP}@example.com`;
const seatsMemberEmail = `seats-member-${STAMP}@example.com`;
const seatsReg = await api('POST', '/auth/register', { body: { email: seatsOwnerEmail, name: 'Dono Seats Smoke', password: 'Senha@123', companyName: `Empresa Seats ${STAMP}` } });
ok('B1 registrar dono (Free)', seatsReg.status === 201, `status ${seatsReg.status}`);
const seatsLogin = await api('POST', '/auth/login', { body: { email: seatsOwnerEmail, password: 'Senha@123' } });
const seatsToken = seatsLogin.data?.accessToken ?? seatsLogin.data?.token ?? seatsLogin.data?.access_token;
ok('B1 login do dono', !!seatsToken, `status ${seatsLogin.status}`);

const seatsSummary = await api('GET', '/payments/seats', { token: seatsToken });
ok('B2 resumo de assentos: Free incluído = 1', seatsSummary.data?.included === 1, `included=${seatsSummary.data?.included}`);
ok('B2 sem assinatura vigente', seatsSummary.data?.hasActiveSubscription === false, String(seatsSummary.data?.hasActiveSubscription));

const secondUser = await api('POST', '/users', { token: seatsToken, body: { email: seatsMemberEmail, name: 'Membro Seats Smoke', password: 'Senha@123', role: 'CONSULTANT' } });
ok('B3 2º usuário BLOQUEADO no Free (402)', secondUser.status === 402, `status ${secondUser.status}`);
ok('B3 código SEAT_REQUIRED no 402', secondUser.data?.code === 'SEAT_REQUIRED', String(secondUser.data?.code));

// Assinatura vigente (TRIALING) — sem stripeSubscriptionId para NÃO chamar o
// Stripe (a cobrança real de assento é dependência externa documentada):
// a regra nova é que com assinatura vigente NÃO há teto de usuários.
const seatsOwner = await prisma.user.findUnique({ where: { email: seatsOwnerEmail } });
cleanupIds.seatsCompanyId = seatsOwner?.companyId;
const bizPlan = await prisma.plan.findUnique({ where: { slug: 'business' } });
const seatsSub = await prisma.subscription.create({
  data: {
    companyId: cleanupIds.seatsCompanyId,
    planId: bizPlan.id,
    status: 'TRIALING',
    billingCycle: 'MONTHLY',
    stripeSubscriptionId: null,
    seatsQuantity: 0,
  },
});
cleanupIds.seatsSubId = seatsSub.id;
ok('B4 assinatura TRIALING semeada (sem Stripe)', !!seatsSub.id);

const secondUserAfter = await api('POST', '/users', { token: seatsToken, body: { email: seatsMemberEmail, name: 'Membro Seats Smoke', password: 'Senha@123', role: 'CONSULTANT' } });
ok('B5 2º usuário LIBERADO com assinatura vigente (sem teto)', secondUserAfter.status === 201, `status ${secondUserAfter.status}`);

const seatsSummaryAfter = await api('GET', '/payments/seats', { token: seatsToken });
ok('B6 resumo passa a ter assinatura vigente', seatsSummaryAfter.data?.hasActiveSubscription === true, String(seatsSummaryAfter.data?.hasActiveSubscription));
ok('B6 incluído do plano BUSINESS (20) + 2 ativos', seatsSummaryAfter.data?.included === 20 && seatsSummaryAfter.data?.activeUsers === 2, `included=${seatsSummaryAfter.data?.included} ativos=${seatsSummaryAfter.data?.activeUsers}`);

// ─────────────────────────────────────────────────────────────────────
// PARTE C — AFILIADOS (atribuição + conversão + fatura + idempotência)
// ─────────────────────────────────────────────────────────────────────
const adminId = (await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' }, select: { id: true } })).id;
const preExisting = await prisma.affiliate.findUnique({ where: { userId: adminId } });

const dash1 = await api('GET', '/affiliates/dashboard', { token });
ok('C1 dashboard do afiliado 200', dash1.status === 200, `status ${dash1.status}`);
const code = dash1.data?.code;
ok('C1 afiliado auto-criado APROVADO com código', !!code && dash1.data?.status === 'APPROVED', code);
if (!preExisting) { cleanupIds.affiliateCreatedByUs = true; cleanupIds.affiliateId = dash1.data?.id; }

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
ok('C4 vínculo de indicação gravado no banco', referred?.referredByCode === code, String(referred?.referredByCode));
ok('C4 clique de origem vinculado', referred?.referredByClickId === clickId, String(referred?.referredByClickId));

const dash2 = await api('GET', '/affiliates/dashboard', { token });
ok('C5 painel lista o cliente indicado', (dash2.data?.referredUsers ?? []).some((u) => u.email === refEmail), `${dash2.data?.referredUsers?.length} indicados`);

// Assinatura do indicado (com stripeSubscriptionId — exigido pelo webhook)
const refSub = await prisma.subscription.create({
  data: {
    companyId: cleanupIds.refCompanyId,
    planId: bizPlan.id,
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
const buildInvoice = (id, number, amountPaid, lines, billingReason) => ({
  id, object: 'invoice', subscription: stripeSubId, number,
  currency: 'brl', amount_due: amountPaid, amount_paid: amountPaid, total: amountPaid,
  status: 'paid', billing_reason: billingReason,
  due_date: Math.floor(Date.now() / 1000),
  hosted_invoice_url: `https://pay.stripe.com/invoice/${id}/test`,
  payment_settings: { payment_method_types: ['card'] },
  lines: { data: lines },
});
const seatLine = { description: 'Assento extra', quantity: 1, amount: 2000, price: { id: 'price_seat_smoke', unit_amount: 2000, metadata: { kind: 'seat' } } };
const planLine = { description: 'Plano Business — NutriGuards', quantity: 1, amount: 9990, price: { id: 'price_plan_smoke', unit_amount: 9990, metadata: {} } };
const evtId1 = `evt_smoke_${STAMP}`;
const event1 = { id: evtId1, object: 'event', type: 'invoice.paid', api_version: '2025-01-27.acacia', data: { object: buildInvoice(`in_smoke_${STAMP}`, `INV-SMOKE-${STAMP}`, 11990, [planLine, seatLine], 'subscription_create') } };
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

const conv1 = await prisma.affiliateConversion.findFirst({ where: { subscriptionId: cleanupIds.refSubId } });
ok('C9 conversão registrada (10% de R$ 119,90 = R$ 11,99)', !!conv1 && conv1.commission === 11.99 && conv1.commissionRate === 10, conv1 ? `commission=${conv1.commission}` : 'nenhuma');
ok('C9 conversão ligada ao clique original', conv1?.clickId === clickId, String(conv1?.clickId));
const affAfter = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C9 saldo do afiliado +R$ 11,99', affAfter?.balance === 11.99 && affAfter?.totalEarned === 11.99, `balance=${affAfter?.balance}`);

// Reenvio do MESMO evento (Stripe retry): dedup por stripeEventId
const wh2 = await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig1 }, rawBody: payload1 });
ok('C10 reenvio do mesmo evento → duplicate', wh2.status === 200 && wh2.data?.received === true && wh2.data?.duplicate === true, JSON.stringify(wh2.data));
const convCount1 = await prisma.affiliateConversion.count({ where: { subscriptionId: cleanupIds.refSubId } });
const affAfter2 = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C10 reenvio NÃO duplica conversão nem saldo', convCount1 === 1 && affAfter2?.balance === 11.99, `conversões=${convCount1} balance=${affAfter2?.balance}`);

// SEGUNDO evento (renovação, outro id de evento) da MESMA assinatura:
// fatura nova é criada, mas a comissão NÃO dobra (uma por assinatura).
const evtId2 = `evt_smoke_${STAMP}_cycle`;
cleanupIds.eventIds.push(evtId2);
const event2 = { id: evtId2, object: 'event', type: 'invoice.paid', api_version: '2025-01-27.acacia', data: { object: buildInvoice(`in_smoke_${STAMP}_2`, `INV-SMOKE-${STAMP}-2`, 9990, [planLine], 'subscription_cycle') } };
const payload2 = JSON.stringify(event2);
const sig2 = stripe.webhooks.generateTestHeaderString({ payload: payload2, secret: WH_SECRET });
const wh3 = await api('POST', '/payments/webhook', { headers: { 'stripe-signature': sig2 }, rawBody: payload2 });
ok('C11 segundo invoice.paid processado', wh3.status === 200 && wh3.data?.received === true, `status ${wh3.status}`);
const invoice2 = await prisma.invoice.findFirst({ where: { stripeInvoiceId: `in_smoke_${STAMP}_2` } });
ok('C11 segunda fatura PAID com breakdown sem assento', invoice2?.status === 'PAID' && invoice2?.breakdown?.seatsQuantity === 0 && invoice2?.breakdown?.planAmount === 99.9, JSON.stringify(invoice2?.breakdown));
const convCount2 = await prisma.affiliateConversion.count({ where: { subscriptionId: cleanupIds.refSubId } });
const affAfter3 = await prisma.affiliate.findUnique({ where: { userId: adminId } });
ok('C11 renovação NÃO duplica comissão (uma por assinatura)', convCount2 === 1 && affAfter3?.balance === 11.99, `conversões=${convCount2} balance=${affAfter3?.balance}`);

// Transparência na área de assinatura do cliente indicado (HTTP)
const refLogin = await api('POST', '/auth/login', { body: { email: refEmail, password: 'Senha@123' } });
const refToken = refLogin.data?.accessToken ?? refLogin.data?.token ?? refLogin.data?.access_token;
const invoices = await api('GET', '/subscriptions/invoices', { token: refToken });
const myInvoice = (invoices.data ?? []).find((inv) => inv.number === `INV-SMOKE-${STAMP}`);
ok('C12 fatura visível na área do cliente', !!myInvoice, `status ${invoices.status}`);
ok('C12 breakdown exposto na fatura (plano + assento)', (myInvoice?.breakdown?.items ?? []).length === 2 && myInvoice?.breakdown?.seatsQuantity === 1 && myInvoice?.breakdown?.seatsAmount === 20, JSON.stringify(myInvoice?.breakdown));

// ─────────────────────────────────────────────────────────────────────
// LIMPEZA (registros criados pelo smoke, via Prisma)
// ─────────────────────────────────────────────────────────────────────
try {
  await prisma.$transaction([
    prisma.webhookEvent.deleteMany({ where: { stripeEventId: { in: cleanupIds.eventIds } } }),
    ...(cleanupIds.refSubId ? [
      prisma.payment.deleteMany({ where: { subscriptionId: cleanupIds.refSubId } }),
      prisma.invoice.deleteMany({ where: { subscriptionId: cleanupIds.refSubId } }),
      prisma.affiliateConversion.deleteMany({ where: { subscriptionId: cleanupIds.refSubId } }),
      prisma.subscription.deleteMany({ where: { id: cleanupIds.refSubId } }),
    ] : []),
    ...(cleanupIds.refCompanyId ? [
      prisma.user.deleteMany({ where: { companyId: cleanupIds.refCompanyId } }),
      prisma.company.deleteMany({ where: { id: cleanupIds.refCompanyId } }),
    ] : []),
    ...(cleanupIds.seatsSubId ? [prisma.subscription.deleteMany({ where: { id: cleanupIds.seatsSubId } })] : []),
    ...(cleanupIds.seatsCompanyId ? [
      prisma.user.deleteMany({ where: { companyId: cleanupIds.seatsCompanyId } }),
      prisma.company.deleteMany({ where: { id: cleanupIds.seatsCompanyId } }),
    ] : []),
    ...(cleanupIds.inspectionId ? [prisma.inspection.deleteMany({ where: { id: cleanupIds.inspectionId } })] : []),
    ...(cleanupIds.checklistId ? [prisma.checklist.deleteMany({ where: { id: cleanupIds.checklistId } })] : []),
    ...(cleanupIds.clickId ? [prisma.affiliateClick.deleteMany({ where: { id: cleanupIds.clickId } })] : []),
    ...(cleanupIds.affiliateCreatedByUs && cleanupIds.affiliateId ? [prisma.affiliate.deleteMany({ where: { id: cleanupIds.affiliateId } })] : []),
  ]);
  ok('limpeza dos registros', true);
} catch (e) {
  ok('limpeza dos registros', false, e?.message);
} finally {
  await prisma.$disconnect();
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
