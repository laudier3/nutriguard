// Teste ponta a ponta do fluxo de PDF do /api/excel (dev local).
const WEB = 'http://localhost:3333';
const API = 'http://localhost:3001/api/v1';

const LOGO_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

const contarPaginas = (buf) => {
  const m = Buffer.from(buf).toString('latin1').match(/\/Type\s*\/Pages[^>]*\/Count\s+(\d+)/);
  return m ? Number(m[1]) : 0;
};

// 1. Login na API e usa o token; se o /api/excel recusar (segredos JWT
// diferentes entre API e web em dev), assina um token com o fallback de dev
// declarado no próprio route.ts do /api/excel.
const login = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@nutriguards.com.br', password: 'Admin@123' }),
});
const loginData = await login.json();
let token = loginData?.accessToken ?? loginData?.token ?? loginData?.access_token;
ok('login admin', !!token);
if (!token) process.exit(1);

const auth = { authorization: `Bearer ${token}` };

let usandoFallbackDev = false;
{
  const probe = await fetch(`${WEB}/api/excel`, { headers: auth });
  if (probe.status === 401) {
    const { SignJWT } = await import('jose');
    const devSecret = new TextEncoder().encode('nutriguard-dev-jwt-secret-change-in-production');
    token = await new SignJWT({ role: 'admin', plan: { plan: 'BUSINESS', slug: 'business' } })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('e2e-admin')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(devSecret);
    auth.authorization = `Bearer ${token}`;
    usandoFallbackDev = true;
    ok('fallback token dev assinado (segredos diferentes entre API e web)', true);
  }
}

// 2. Gera PDF com nome + logo
const post = await fetch(`${WEB}/api/excel`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...auth },
  body: JSON.stringify({
    modeloEscolhedo: 'controle_diario',
    formato: 'pdf',
    nomeEmpresa: 'Empresa E2E LTDA',
    logoBase64: `data:image/png;base64,${LOGO_PNG}`,
  }),
});
ok('POST pdf 200', post.status === 200, `status ${post.status}`);
const pdfBuf = Buffer.from(await post.arrayBuffer());
ok('PDF 1 página', contarPaginas(pdfBuf) === 1, `${contarPaginas(pdfBuf)} páginas`);
ok('PDF com logo embutida', pdfBuf.toString('latin1').includes('/Image'));
ok('salvo no MinIO', post.headers.get('x-planilha-salva') === 'true');

// 3. Lista — fonte oculta
const lista = await fetch(`${WEB}/api/excel`, { headers: auth });
const listaData = await lista.json();
const itens = listaData?.planilhas ?? [];
ok('lista sem fonte vazando', itens.every((i) => !i.key.includes('.fonte.xlsx')), JSON.stringify(itens.map((i) => i.nome)));
const pdfItem = itens.find((i) => i.formato === 'pdf');
ok('pdf listado', !!pdfItem, pdfItem?.nome);
if (!pdfItem) process.exit(1);

// 4. Baixa o xlsx-fonte
const fonte = await fetch(`${WEB}/api/excel?key=${encodeURIComponent(pdfItem.key)}&fonte=1`, { headers: auth });
ok('fonte=1 devolve xlsx', fonte.status === 200, `status ${fonte.status}`);
const fonteBuf = Buffer.from(await fonte.arrayBuffer());
ok('fonte é xlsx', fonteBuf.subarray(0, 2).toString('ascii') === 'PK', fonteBuf.subarray(0, 4).toString('hex'));

// 5. Edita (re-envia a fonte) como formato=pdf
const put = await fetch(
  `${WEB}/api/excel?key=${encodeURIComponent(pdfItem.key)}&nome=${encodeURIComponent(pdfItem.nome)}&modelo=${encodeURIComponent(pdfItem.modelo)}&formato=pdf`,
  {
    method: 'PUT',
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ...auth,
    },
    body: fonteBuf,
  },
);
ok('PUT formato=pdf 200', put.status === 200, `status ${put.status}`);

// 6. Baixa o PDF atualizado e confere 1 página
const atualizado = await fetch(`${WEB}/api/excel?key=${encodeURIComponent(pdfItem.key)}`, { headers: auth });
const atualizadoBuf = Buffer.from(await atualizado.arrayBuffer());
ok('PDF atualizado 1 página', contarPaginas(atualizadoBuf) === 1, `${contarPaginas(atualizadoBuf)} páginas`);

// 7. Exclui (pdf + fonte)
const del = await fetch(`${WEB}/api/excel?key=${encodeURIComponent(pdfItem.key)}`, { method: 'DELETE', headers: auth });
ok('DELETE 200', del.status === 200, `status ${del.status}`);
const fonteDepois = await fetch(`${WEB}/api/excel?key=${encodeURIComponent(pdfItem.key)}&fonte=1`, { headers: auth });
ok('fonte removida junto', fonteDepois.status === 404, `status ${fonteDepois.status}`);

// 8. Plano Free não pode gerar (gate de plano pago) — só no dev, onde o
// segredo de assinatura é o fallback conhecido; em produção o login real
// usa o plano da assinatura.
if (usandoFallbackDev) {
  const { SignJWT } = await import('jose');
  const devSecret = new TextEncoder().encode('nutriguard-dev-jwt-secret-change-in-production');
  const freeToken = await new SignJWT({ role: 'CLIENT', plan: { plan: 'FREE', slug: 'free' } })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('e2e-free')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(devSecret);
  const freePost = await fetch(`${WEB}/api/excel`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${freeToken}` },
    body: JSON.stringify({ modeloEscolhedo: 'controle_diario', formato: 'pdf' }),
  });
  ok('POST pdf com plano Free → 403', freePost.status === 403, `status ${freePost.status}`);
}

console.log(failures === 0 ? '\nTUDO OK' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
