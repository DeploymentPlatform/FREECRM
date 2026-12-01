// End-to-end API tests. Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { resetConfigCache } from '../workspace.js';
import { createApp } from '../app.js';
import { runScheduledWorkflows } from '../workflows.js';

let server;
let base;
let cookie = '';

async function api(method, path, body, extraHeaders = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-sahaya-client': 'web', cookie, ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}

before(async () => {
  openDb(':memory:');
  resetConfigCache();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('setup creates admin and applies template with sample data', async () => {
  const r = await api('POST', '/setup', {
    businessName: 'Test Realty', name: 'Admin', email: 'admin@example.com', password: 'password123',
    templateId: 'real-estate', sampleData: true,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.user.role, 'admin');
  assert.ok(r.body.config.objects.find((o) => o.key === 'leads'));
  const again = await api('POST', '/setup', { businessName: 'x' });
  assert.equal(again.status, 400);
});

test('requests without the client header are blocked (CSRF guard)', async () => {
  const r = await api('POST', '/records/leads', { name: 'X', phone: '1' }, { 'x-sahaya-client': '' });
  assert.equal(r.status, 403);
});

test('creating a lead runs the "call new lead" workflow', async () => {
  const r = await api('POST', '/records/leads', { name: 'Test Lead', phone: '+91 99999 00000', source: 'website', budget: '50,00,000' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.data.source, 'Website', 'select values are matched case-insensitively');
  assert.equal(r.body.data.budget, 5000000);
  assert.equal(r.body.stage, 'new', 'first stage is the default');
  assert.ok(r.body.data.next_follow_up, 'workflow set next_follow_up');
  const detail = await api('GET', `/records/leads/${r.body.id}`);
  assert.ok(detail.body.tasks.some((t) => t.title.startsWith('Call Test Lead')), 'task was created');
});

test('validation errors are friendly', async () => {
  const r = await api('POST', '/records/leads', { name: 'No phone' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Phone/);
  const bad = await api('POST', '/records/leads', { name: 'A', phone: '1', source: 'Nope' });
  assert.equal(bad.status, 400);
});

test('stage change triggers stage workflows and logs activity', async () => {
  const { body: lead } = await api('POST', '/records/leads', { name: 'Stage Test', phone: '1' });
  const r = await api('PATCH', `/records/leads/${lead.id}`, { stage: 'booked' });
  assert.equal(r.body.stage, 'booked');
  const detail = await api('GET', `/records/leads/${lead.id}`);
  assert.ok(detail.body.activities.some((a) => a.type === 'stage'));
  assert.ok(detail.body.notes.some((n) => n.body.includes('Booked on')));
});

test('date workflows run once per record and date', async () => {
  const tomorrow = new Date(Date.now() + 86400_000);
  const d = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  const { body: lead } = await api('POST', '/records/leads', { name: 'Visit Lead', phone: '1' });
  await api('POST', '/records/site_visits', { lead: lead.id, visit_date: d });
  const first = runScheduledWorkflows();
  const second = runScheduledWorkflows();
  assert.ok(first >= 1);
  assert.equal(second, 0);
});

test('list, search, filter and CSV export/import', async () => {
  const list = await api('GET', '/records/leads?stage=booked');
  assert.ok(list.body.items.every((x) => x.stage === 'booked'));
  const search = await api('GET', '/search?q=Anil');
  assert.ok(search.body.some((x) => x.title === 'Anil Kumar'));
  const csv = await api('GET', '/records/leads/export');
  assert.match(csv.body, /Name,Phone/);
  const imp = await api('POST', '/records/leads/import', { csv: 'Name,Phone,Source\nImported One,123,Referral\nBad Row,,Referral' });
  assert.equal(imp.body.created, 1);
  assert.equal(imp.body.errorCount, 1);
});

test('config can be customized and bad config is rejected', async () => {
  const { body } = await api('GET', '/config');
  const cfg = body.config;
  cfg.objects[0].fields.push({ key: 'whatsapp_opt_in', label: 'WhatsApp opt-in', type: 'checkbox' });
  const ok = await api('PUT', '/config', { config: cfg });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  cfg.objects[0].fields.push({ key: 'Bad Key', label: 'x', type: 'nope' });
  const bad = await api('PUT', '/config', { config: cfg });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.details.length >= 2);
});

test('members cannot change config; API tokens work', async () => {
  await api('POST', '/users', { name: 'Member', email: 'm@example.com', password: 'password123', role: 'member' });
  const tok = await api('POST', '/tokens', { name: 'Website' });
  assert.equal(tok.status, 201);
  const saved = cookie;
  cookie = '';
  const viaToken = await fetch(`${base}/api/records/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tok.body.token}` },
    body: JSON.stringify({ name: 'From website', phone: '555' }),
  });
  assert.equal(viaToken.status, 201);
  const login = await api('POST', '/auth/login', { email: 'm@example.com', password: 'password123' });
  assert.equal(login.status, 200);
  const denied = await api('PUT', '/config', { config: {} });
  assert.equal(denied.status, 403);
  cookie = saved;
});

test('dashboard computes widgets', async () => {
  const r = await api('GET', '/dashboard');
  assert.equal(r.status, 200);
  assert.ok(r.body.widgets.length >= 4);
  assert.ok(r.body.widgets.every((w) => !w.error));
});
