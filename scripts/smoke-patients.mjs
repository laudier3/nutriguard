// Smoke test HTTP — área nutricional (fase 3): CRUD de pacientes,
// planos alimentares (refeições/itens), água (meta única + consumo),
// peso/evolução, portal do paciente (grant/revoke, LGPD, role CLIENT).
//
// Uso (com a API local rodando e o seed aplicado):
//   node scripts/smoke-patients.mjs
// Requisitos: API em http://localhost:3001 (apps/api) e admin do seed
// (admin@nutriguards.com.br / Admin@123). Limpa os registros criados ao final.

const BASE = 'http://localhost:3001/api/v1';
const STAMP = Date.now();
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.arrayBuffer();
  return { status: res.status, data };
}

// ── 1. Login do nutricionista (admin do seed) ─────────────────────────
const login = await api('POST', '/auth/login', { body: { email: 'admin@nutriguards.com.br', password: 'Admin@123' } });
ok('login admin', login.status === 200 || login.status === 201, `status ${login.status}`);
const token = login.data?.accessToken ?? login.data?.token ?? login.data?.access_token;
ok('token presente', !!token);
if (!token) { console.log('Abortando: sem token'); process.exit(1); }

// ── 2. CRUD de paciente ────────────────────────────────────────────────
const created = await api('POST', '/patients', { token, body: {
  name: `Paciente Smoke ${STAMP}`,
  email: `smoke-${STAMP}@example.com`,
  phone: '(11) 98888-0000',
  gender: 'FEMALE',
  heightCm: 165,
  goalWeightKg: 60,
  notes: 'Nota privada do nutricionista (não pode vazar no portal)',
} });
ok('criar paciente 201', created.status === 201, `status ${created.status}`);
const patientId = created.data?.id;
ok('paciente tem id', !!patientId);

const list = await api('GET', `/patients?search=Smoke%20${STAMP}`, { token });
ok('busca encontra o paciente', list.status === 200 && (list.data?.data ?? []).some((p) => p.id === patientId));

const detail = await api('GET', `/patients/${patientId}`, { token });
ok('detalhe 200', detail.status === 200, `status ${detail.status}`);
ok('detalhe sem acesso ao portal', detail.data?.hasPortalAccess === false, String(detail.data?.hasPortalAccess));
ok('detalhe expõe notas (nutricionista)', detail.data?.notes?.includes('privada'), 'campo notes presente');

const updated = await api('PATCH', `/patients/${patientId}`, { token, body: { phone: '(11) 97777-0000' } });
ok('atualizar paciente', updated.status === 200 && updated.data?.phone === '(11) 97777-0000', `status ${updated.status}`);

// ── 3. Plano alimentar com refeições e itens ───────────────────────────
const plan = await api('POST', `/patients/${patientId}/meal-plans`, { token, body: {
  name: `Plano Smoke ${STAMP}`,
  startDate: '2026-10-19',
  dailyKcal: 2200,
  dailyProteinG: 120,
  meals: [
    { title: 'Café da manhã', timeHint: '08:00', items: [
      { description: 'Ovos mexidos', quantity: '2 un', proteinG: 12 },
      { description: 'Suco de laranja', quantity: '200 ml', kcal: 90 },
    ] },
    { title: 'Almoço', timeHint: '12:30', items: [
      { description: 'Frango grelhado', quantity: '150 g', proteinG: 35 },
    ] },
  ],
} });
ok('criar plano alimentar 201', plan.status === 201, `status ${plan.status}`);
const planId = plan.data?.id;
ok('plano com 2 refeições aninhadas', plan.data?.meals?.length === 2, `${plan.data?.meals?.length} refeições`);
ok('refeição com 2 itens', plan.data?.meals?.[0]?.items?.length === 2, `${plan.data?.meals?.[0]?.items?.length} itens`);

const planDetail = await api('GET', `/patients/meal-plans/${planId}`, { token });
ok('detalhe do plano 200', planDetail.status === 200, `status ${planDetail.status}`);

const planUpdated = await api('PATCH', `/patients/meal-plans/${planId}`, { token, body: {
  dailyKcal: 2000,
  meals: [{ title: 'Jantar', timeHint: '20:00', items: [{ description: 'Sopa de legumes', quantity: '300 ml' }] }],
} });
ok('substituir refeições (1 refeição)', planUpdated.status === 200 && planUpdated.data?.meals?.length === 1, `${planUpdated.data?.meals?.length} refeições`);
ok('refeição nova é Jantar', planUpdated.data?.meals?.[0]?.title === 'Jantar', planUpdated.data?.meals?.[0]?.title);

// ── 4. Água: meta única + consumo ──────────────────────────────────────
const goal1 = await api('POST', `/patients/${patientId}/water-goals`, { token, body: {
  dailyTargetMl: 2000, reminderTimes: ['08:00', '12:00'],
} });
ok('criar meta de água', goal1.status === 201, `status ${goal1.status}`);

const goal2 = await api('POST', `/patients/${patientId}/water-goals`, { token, body: {
  dailyTargetMl: 2500, reminderTimes: ['09:00'],
} });
ok('criar segunda meta', goal2.status === 201, `status ${goal2.status}`);

const goals = await api('GET', `/patients/${patientId}/water-goals`, { token });
const activeGoals = (goals.data ?? []).filter((g) => g.isActive);
ok('somente UMA meta ativa', activeGoals.length === 1, `${activeGoals.length} ativas`);
ok('meta ativa é a nova (2500)', activeGoals[0]?.dailyTargetMl === 2500, `${activeGoals[0]?.dailyTargetMl} ml`);

const intake = await api('POST', `/patients/${patientId}/water-intakes`, { token, body: { amountMl: 500 } });
ok('registrar consumo', intake.status === 201, `status ${intake.status}`);

const intakes = await api('GET', `/patients/${patientId}/water-intakes?date=2026-10-19`, { token });
ok('consumo listado', (intakes.data ?? []).length >= 1, `${intakes.data?.length} registros`);

const detailAfterWater = await api('GET', `/patients/${patientId}`, { token });
ok('detalhe traz meta + consumo de hoje', detailAfterWater.data?.waterGoal?.dailyTargetMl === 2500 && detailAfterWater.data?.waterGoal?.todayIntakeMl >= 500, `${detailAfterWater.data?.waterGoal?.todayIntakeMl} ml`);

// ── 5. Peso e evolução ─────────────────────────────────────────────────
const weight = await api('POST', `/patients/${patientId}/weights`, { token, body: { weightKg: 62.5 } });
ok('registrar peso', weight.status === 201, `status ${weight.status}`);
const weights = await api('GET', `/patients/${patientId}/weights`, { token });
ok('peso listado', (weights.data ?? []).length >= 1, `${weights.data?.length} registros`);

const evo = await api('POST', `/patients/${patientId}/evolution`, { token, body: { type: 'measurement', title: 'Circunferência', content: 'Cintura 72 cm' } });
ok('registrar evolução (nutricionista)', evo.status === 201, `status ${evo.status}`);
const evos = await api('GET', `/patients/${patientId}/evolution`, { token });
ok('evolução listada', (evos.data ?? []).length >= 1, `${evos.data?.length} registros`);

// ── 6. Portal do paciente: grant → login CLIENT → dashboard ────────────
const portalEmail = `portal-${STAMP}@example.com`;
const portalPassword = 'Portal@123';
const grant = await api('POST', `/patients/${patientId}/portal-access`, { token, body: { email: portalEmail, password: portalPassword } });
ok('conceder acesso ao portal', grant.status === 201, `status ${grant.status}`);

const detailAfterGrant = await api('GET', `/patients/${patientId}`, { token });
ok('paciente com acesso ao portal', detailAfterGrant.data?.hasPortalAccess === true, String(detailAfterGrant.data?.hasPortalAccess));

const clientLogin = await api('POST', '/auth/login', { body: { email: portalEmail, password: portalPassword } });
ok('login CLIENT', clientLogin.status === 200 || clientLogin.status === 201, `status ${clientLogin.status}`);
const clientToken = clientLogin.data?.accessToken ?? clientLogin.data?.token ?? clientLogin.data?.access_token;
ok('token CLIENT presente', !!clientToken);

if (clientToken) {
  const dash = await api('GET', '/patients/portal/dashboard', { token: clientToken });
  ok('dashboard do portal 200', dash.status === 200, `status ${dash.status}`);
  const dashJson = JSON.stringify(dash.data ?? {});
  ok('dashboard NÃO expõe notas privadas (LGPD)', !dashJson.includes('privada'), 'notas ausentes');
  ok('dashboard traz plano ativo', dash.data?.mealPlan?.name === `Plano Smoke ${STAMP}`, dash.data?.mealPlan?.name);
  ok('dashboard traz meta de água', dash.data?.water?.goal?.dailyTargetMl === 2500, `${dash.data?.water?.goal?.dailyTargetMl} ml`);

  const clientIntake = await api('POST', '/patients/portal/water-intakes', { token: clientToken, body: { amountMl: 300 } });
  ok('CLIENT registra água', clientIntake.status === 201, `status ${clientIntake.status}`);

  const clientEvo = await api('POST', '/patients/portal/evolution', { token: clientToken, body: { type: 'appointment', content: 'Senti melhora' } });
  ok('CLIENT registra evolução', clientEvo.status === 201, `status ${clientEvo.status}`);
  ok('tipo forçado para note', clientEvo.data?.type === 'note', String(clientEvo.data?.type));

  const clientWeight = await api('POST', '/patients/portal/weights', { token: clientToken, body: { weightKg: 62.1 } });
  ok('CLIENT registra peso', clientWeight.status === 201, `status ${clientWeight.status}`);

  // CLIENT não acessa os endpoints do nutricionista
  const forbidden = await api('GET', '/patients', { token: clientToken });
  ok('CLIENT bloqueado em /patients (403)', forbidden.status === 403, `status ${forbidden.status}`);

  const forbiddenPortal2 = await api('GET', `/patients/${patientId}`, { token: clientToken });
  ok('CLIENT bloqueado no detalhe (403)', forbiddenPortal2.status === 403, `status ${forbiddenPortal2.status}`);
}

// ── 7. Revogação ───────────────────────────────────────────────────────
const revoke = await api('DELETE', `/patients/${patientId}/portal-access`, { token });
ok('revogar acesso', revoke.status === 200, `status ${revoke.status}`);

const clientLoginAfter = await api('POST', '/auth/login', { body: { email: portalEmail, password: portalPassword } });
ok('CLIENT não loga após revogação', clientLoginAfter.status !== 200 && clientLoginAfter.status !== 201, `status ${clientLoginAfter.status}`);

// ── 8. Soft delete ─────────────────────────────────────────────────────
const del = await api('DELETE', `/patients/${patientId}`, { token });
ok('desativar paciente (soft)', del.status === 200, `status ${del.status}`);
const detailAfterDelete = await api('GET', `/patients/${patientId}`, { token });
ok('paciente não listável após delete (404)', detailAfterDelete.status === 404, `status ${detailAfterDelete.status}`);

// ── 9. Limpeza (registros hard-deletados via Prisma) ───────────────────
// @prisma/client é hoisted para o node_modules raiz do monorepo — resolve
// a partir do apps/api para usar a mesma árvore de dependências da API.
import { createRequire } from 'node:module';
const requireFromApi = createRequire('/home/hk/projetos/nutriguard/apps/api/package.json');
const { PrismaClient } = requireFromApi('@prisma/client');
const prisma = new PrismaClient();
try {
  await prisma.$transaction([
    prisma.waterIntake.deleteMany({ where: { patientId } }),
    prisma.waterGoal.deleteMany({ where: { patientId } }),
    prisma.weightEntry.deleteMany({ where: { patientId } }),
    prisma.evolutionEntry.deleteMany({ where: { patientId } }),
    prisma.mealPlan.deleteMany({ where: { patientId } }),
    prisma.patient.deleteMany({ where: { id: patientId } }),
    prisma.user.deleteMany({ where: { email: portalEmail } }),
  ]);
  ok('limpeza dos registros', true);
} catch (e) {
  ok('limpeza dos registros', false, e?.message);
} finally {
  await prisma.$disconnect();
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
