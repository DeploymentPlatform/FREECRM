// Tests for edge cases found in code review: tokens, CSV, dates, old values, config shape, webhooks.
// Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDb } from '../db.js';
import { resetConfigCache } from '../workspace.js';
import { createApp } from '../app.js';
import { interpolate, runScheduledWorkflows } from '../workflows.js';
import { parseCsv } from '../csv.js';

let server;
let base;
let cookie = '';

async function api(method, path, body) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-sahaya-client': 'web', cookie },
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
  const r = await api('POST', '/setup', {
    businessName: 'Edge Cases', name: 'Admin', email: 'admin@example.com', password: 'password123',
    templateId: 'real-estate', sampleData: true,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

after(() => server.close());

test('"add records only" API tokens cannot read or change anything else', async () => {
  const create = await api('POST', '/tokens', { name: 'Website form', scope: 'create' });
  const full = await api('POST', '/tokens', { name: 'Zapier', scope: 'full' });
  assert.equal(create.body.scope, 'create');
  assert.equal((await api('POST', '/tokens', { name: 'Bad', scope: 'root' })).status, 400);
  const call = (token, method, path, body) => fetch(`${base}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal((await call(create.body.token, 'POST', '/records/leads', { name: 'Form lead', phone: '777' })).status, 201);
  assert.equal((await call(create.body.token, 'GET', '/records/leads')).status, 403);
  assert.equal((await call(create.body.token, 'GET', '/me')).status, 403);
  assert.equal((await call(create.body.token, 'GET', '/config')).status, 403);
  assert.equal((await call(create.body.token, 'POST', '/users', { name: 'x', email: 'x@x.com', password: 'password123' })).status, 403);
  assert.equal((await call(create.body.token, 'GET', '/health')).status, 200);
  assert.equal((await call(full.body.token, 'GET', '/records/leads')).status, 200);
});

test('CSV: a quote inside a cell does not swallow the next rows', async () => {
  assert.deepEqual(parseCsv('Name,Phone\nPizza 12" Co,111\nAnil,222'), [['Name', 'Phone'], ['Pizza 12" Co', '111'], ['Anil', '222']]);
  assert.deepEqual(parseCsv('a,b\n"x, ""y""",2'), [['a', 'b'], ['x, "y"', '2']]);
  assert.deepEqual(parseCsv('﻿a,b\r\n"multi\nline",2\r\n'), [['a', 'b'], ['multi\nline', '2']]);
  assert.throws(() => parseCsv('a,b\n"never closed,1\n2,3'), /never closed/);
  const bad = await api('POST', '/records/leads/import', { csv: 'Name,Phone\n"Open quote,1\nNext,2' });
  assert.equal(bad.status, 400);
  const ok = await api('POST', '/records/leads/import', { csv: 'Name,Phone\nPizza 12" Co,111\nSecond Row,222' });
  assert.equal(ok.body.created, 2, JSON.stringify(ok.body));
});

test('dates are read day first and impossible dates are rejected', async () => {
  const lead = (await api('POST', '/records/leads', { name: 'Date Test', phone: '888' })).body;
  const patch = (v) => api('PATCH', `/records/leads/${lead.id}`, { next_follow_up: v });
  assert.equal((await patch('05/08/2026')).body.data.next_follow_up, '2026-08-05');
  assert.equal((await patch('13-08-2026')).body.data.next_follow_up, '2026-08-13');
  assert.equal((await patch('7.9.26')).body.data.next_follow_up, '2026-09-07');
  assert.equal((await patch('5 Aug 2026')).body.data.next_follow_up, '2026-08-05');
  assert.equal((await patch('2026-08-09')).body.data.next_follow_up, '2026-08-09');
  assert.equal((await patch('2026-02-30')).status, 400);
  assert.equal((await patch('31/02/2026')).status, 400);
  assert.equal((await patch('soon')).status, 400);
});

test('records stay editable after an option is removed in Customize', async () => {
  const lead = (await api('POST', '/records/leads', { name: 'Old Option', phone: '999', source: 'Walk-in' })).body;
  const { body } = await api('GET', '/config');
  const cfg = body.config;
  const source = cfg.objects.find((o) => o.key === 'leads').fields.find((f) => f.key === 'source');
  const before = [...source.options];
  source.options = source.options.filter((o) => o !== 'Walk-in');
  assert.equal((await api('PUT', '/config', { config: cfg })).status, 200);
  const fresh = (await api('GET', `/records/leads/${lead.id}`)).body.record;
  const save = await api('PATCH', `/records/leads/${lead.id}`, { ...fresh.data, name: 'Old Option Edited' });
  assert.equal(save.status, 200, JSON.stringify(save.body));
  assert.equal(save.body.data.source, 'Walk-in', 'old value is kept');
  const other = (await api('POST', '/records/leads', { name: 'New Lead', phone: '1000' })).body;
  assert.equal((await api('PATCH', `/records/leads/${other.id}`, { source: 'Walk-in' })).status, 400, 'removed option cannot be picked again');
  source.options = before;
  assert.equal((await api('PUT', '/config', { config: cfg })).status, 200);
});

test('links by name work even when the name is a number', async () => {
  const { body } = await api('GET', '/config');
  const cfg = body.config;
  const props = cfg.objects.find((o) => o.key === 'properties');
  const prop = (await api('POST', '/records/properties', { [props.primaryField]: '101', ...requiredValues(props) })).body;
  assert.ok(prop.id, JSON.stringify(prop));
  const lead = await api('POST', '/records/leads', { name: 'Room Buyer', phone: '1212', interested_property: '101' });
  assert.equal(lead.status, 201, JSON.stringify(lead.body));
  assert.equal(lead.body.data.interested_property, prop.id);
  const byId = await api('POST', '/records/leads', { name: 'Id Buyer', phone: '1313', interested_property: prop.id });
  assert.equal(byId.body.data.interested_property, prop.id);
});

function requiredValues(obj) {
  const out = {};
  for (const f of obj.fields) {
    if (!f.required || f.key === obj.primaryField) continue;
    if (f.type === 'select') out[f.key] = f.options[0];
    else if (['number', 'currency', 'percent'].includes(f.type)) out[f.key] = 1;
    else if (f.type === 'date') out[f.key] = '2026-01-01';
    else if (f.type !== 'stage') out[f.key] = 'x';
  }
  return out;
}

test('broken config shapes are rejected with a clear message', async () => {
  const { body } = await api('GET', '/config');
  const changes = [
    (c) => { c.objects = [null]; },
    (c) => { c.objects[0].icon = {}; },
    (c) => { c.objects[0].label = 5; },
    (c) => { c.objects[0].fields[0] = 'name'; },
    (c) => { c.objects[0].pipeline.stages[0].label = ['x']; },
    (c) => { c.workflows = {}; },
    (c) => { c.workflows[0].actions = 'none'; },
  ];
  for (const change of changes) {
    const cfg = structuredClone(body.config);
    change(cfg);
    const r = await api('PUT', '/config', { config: cfg });
    assert.equal(r.status, 400, `${change}: ${JSON.stringify(r.body)}`);
  }
  assert.equal((await api('GET', '/config')).status, 200, 'saved config is unchanged');
});

test('automations never expose private user columns', () => {
  const user = { id: 1, name: 'Admin', email: 'a@example.com', role: 'admin', password_hash: 'secret-hash' };
  const ctx = { obj: { key: 'leads', label: 'Lead', fields: [] }, record: { id: 1, title: 'X', data: {}, owner_id: null }, user };
  assert.equal(interpolate('{{user.name}}|{{user.password_hash}}|{{owner.password_hash}}', ctx), 'Admin||');
});

test('list limits are clamped', async () => {
  assert.equal((await api('GET', '/records/leads?limit=0.5')).status, 200);
  assert.equal((await api('GET', '/records/leads?limit=-1')).body.items.length, 1);
  assert.equal((await api('GET', '/records/leads?limit=abc&offset=-5')).status, 200);
});

test('a failing webhook for a deleted record does not crash the server', async () => {
  const hook = http.createServer((_req, res) => setTimeout(() => { res.statusCode = 500; res.end(); }, 150));
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const { body } = await api('GET', '/config');
  const saved = structuredClone(body.config);
  const cfg = body.config;
  cfg.workflows.push({
    id: 'test-hook', name: 'Test webhook', trigger: { type: 'record.created', object: 'leads' },
    actions: [{ type: 'send_webhook', url: `http://127.0.0.1:${hook.address().port}/hook` }],
  });
  assert.equal((await api('PUT', '/config', { config: cfg })).status, 200);
  const lead = (await api('POST', '/records/leads', { name: 'Hook Lead', phone: '4242' })).body;
  assert.equal((await api('DELETE', `/records/leads/${lead.id}`)).status, 200);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal((await api('GET', '/records/leads?limit=1')).status, 200, 'server still answers');
  await api('PUT', '/config', { config: saved });
  await new Promise((r) => hook.close(r));
});

test('date reminders on date-and-time fields use the local day', async () => {
  const { body } = await api('GET', '/config');
  const saved = structuredClone(body.config);
  const cfg = body.config;
  cfg.objects.find((o) => o.key === 'leads').fields.push({ key: 'visit_at', label: 'Visit at', type: 'datetime' });
  cfg.workflows.push({
    id: 'visit-today', name: 'Visit today', trigger: { type: 'date.reached', object: 'leads', field: 'visit_at' },
    actions: [{ type: 'add_note', text: 'Visit is today' }],
  });
  assert.equal((await api('PUT', '/config', { config: cfg })).status, 200);
  const early = new Date(); early.setHours(0, 30, 0, 0); // 00:30 today, local time
  const late = new Date(); late.setHours(23, 45, 0, 0);
  const lastNight = new Date(early.getTime() - 60 * 60 * 1000); // 23:30 yesterday
  for (const [name, at] of [['Early', early], ['Late', late], ['Last night', lastNight]]) {
    const r = await api('POST', '/records/leads', { name, phone: '5151', visit_at: at.toISOString() });
    assert.equal(r.status, 201, JSON.stringify(r.body));
  }
  assert.equal(runScheduledWorkflows(new Date()), 2, 'only the two visits on the local day run');
  await api('PUT', '/config', { config: saved });
});
