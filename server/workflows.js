// Workflow automation engine.
//
// A workflow = trigger + conditions + actions, for example:
//   When a Lead is created  →  if Source is "Website"  →  create task "Call {{name}}" due in 1 hour.
//
// Triggers: record.created, record.updated, stage.changed, date.reached (checked by a timer).
// Actions:  create_task, update_field, add_note, create_record, send_email, send_webhook.

import { getDb, nowIso } from './db.js';
import { getConfig } from './workspace.js';
import {
  createRecord, updateRecord, displayValue, isEmpty, logActivity, serialize, getRow, localDate,
} from './records.js';
import { queueEmail } from './email.js';

const MAX_DEPTH = 3;

// ---------- helpers ----------

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** "30m", "2h", "1d", "1w" or a number of days → Date */
export function parseDuration(value, from = new Date()) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') return addDays(from, value);
  const m = String(value).trim().match(/^(-?\d+)\s*(m|min|h|d|w)?$/i);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] || 'd').toLowerCase();
  const ms = { m: 60_000, min: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[unit];
  return new Date(from.getTime() + n * ms);
}

function userById(id) {
  if (!id) return null;
  return getDb().prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(id) || null;
}

/** Replace {{placeholders}} in text with values from the record. */
export function interpolate(template, ctx) {
  if (typeof template !== 'string') return template;
  return template.replace(/\{\{\s*([a-zA-Z0-9_.+-]+)\s*\}\}/g, (_, expr) => {
    const v = resolveExpr(expr, ctx);
    return v === undefined || v === null ? '' : String(v);
  });
}

const SAFE_USER_PROPS = new Set(['id', 'name', 'email', 'role']);

function resolveExpr(expr, { obj, record, user }) {
  const today = expr.match(/^today([+-]\d+)?$/);
  if (today) return localDate(addDays(new Date(), Number(today[1] || 0)));
  if (expr === 'now') return nowIso();
  if (!record) return '';
  if (expr === 'id') return record.id;
  if (expr === 'title') return record.title;
  if (expr === 'object.label') return obj.label;
  if (expr === 'record.url') return `${(process.env.APP_URL || '').replace(/\/$/, '')}/r/${obj.key}/${record.id}`;
  if (expr.startsWith('owner.') || expr.startsWith('user.')) {
    const [who, prop] = expr.split('.');
    if (!SAFE_USER_PROPS.has(prop)) return ''; // never expose password hashes or other private columns
    const u = who === 'owner' ? userById(record.owner_id) : user;
    return u ? u[prop] ?? '' : '';
  }
  if (expr === 'stage') {
    const f = obj.fields.find((x) => x.type === 'stage');
    return f ? displayValue(f, record.data[f.key], obj) : '';
  }
  const field = obj.fields.find((f) => f.key === expr);
  if (field) return displayValue(field, record.data[field.key], obj);
  return '';
}

// ---------- conditions ----------

function asNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

function compare(a, b) {
  const na = asNumber(a);
  const nb = asNumber(b);
  if (na !== null && nb !== null) return na - nb;
  return String(a ?? '').localeCompare(String(b ?? ''));
}

export function checkCondition(cond, record, ctx, changes = []) {
  const actual = cond.field === 'stage' && !ctx.obj.fields.some((f) => f.key === 'stage') ? record.stage : record.data[cond.field];
  let expected = cond.value;
  if (typeof expected === 'string') expected = interpolate(expected, ctx);
  if (Array.isArray(expected)) expected = expected.map((x) => (typeof x === 'string' ? interpolate(x, ctx) : x));
  const lower = (x) => String(x ?? '').toLowerCase();
  switch (cond.op) {
    case 'empty': return isEmpty(actual);
    case 'not_empty': return !isEmpty(actual);
    case 'changed': return changes.includes(cond.field);
    case 'eq':
      if (Array.isArray(actual)) return actual.some((x) => lower(x) === lower(expected));
      if (typeof actual === 'boolean') return actual === (expected === true || lower(expected) === 'true');
      return lower(actual) === lower(expected);
    case 'neq':
      return !checkCondition({ ...cond, op: 'eq' }, record, ctx, changes);
    case 'in': {
      const list = (Array.isArray(expected) ? expected : String(expected).split(',')).map(lower);
      return Array.isArray(actual) ? actual.some((x) => list.includes(lower(x))) : list.includes(lower(actual));
    }
    case 'not_in':
      return !checkCondition({ ...cond, op: 'in' }, record, ctx, changes);
    case 'contains':
      return Array.isArray(actual) ? actual.some((x) => lower(x) === lower(expected)) : lower(actual).includes(lower(expected));
    case 'not_contains':
      return !checkCondition({ ...cond, op: 'contains' }, record, ctx, changes);
    case 'gt': return !isEmpty(actual) && compare(actual, expected) > 0;
    case 'gte': return !isEmpty(actual) && compare(actual, expected) >= 0;
    case 'lt': return !isEmpty(actual) && compare(actual, expected) < 0;
    case 'lte': return !isEmpty(actual) && compare(actual, expected) <= 0;
    default: return false;
  }
}

export function checkConditions(conditions, record, ctx, changes) {
  return (conditions || []).every((c) => checkCondition(c, record, ctx, changes));
}

// ---------- triggers ----------

function matchesTrigger(trigger, event) {
  if (trigger.object !== event.object) return false;
  if (trigger.type !== event.type) return false;
  if (event.type === 'record.updated') {
    if (trigger.field && !event.changes.includes(trigger.field)) return false;
    if (trigger.field && trigger.to !== undefined && trigger.to !== '') {
      const v = event.record.data[trigger.field];
      if (String(v).toLowerCase() !== String(trigger.to).toLowerCase()) return false;
    }
  }
  if (event.type === 'stage.changed') {
    if (trigger.to && trigger.to !== event.to) return false;
    if (trigger.from && trigger.from !== event.from) return false;
  }
  return true;
}

// ---------- actions ----------

function pickAssignee(assignTo, record, actor) {
  const db = getDb();
  if (assignTo && assignTo !== 'owner' && assignTo !== 'actor') {
    const u = db.prepare('SELECT id FROM users WHERE (email = ? COLLATE NOCASE OR id = ?) AND active = 1').get(String(assignTo), Number(assignTo) || -1);
    if (u) return u.id;
  }
  if (assignTo === 'actor' && actor) return actor.id;
  if (record.owner_id) return record.owner_id;
  if (actor) return actor.id;
  return db.prepare("SELECT id FROM users WHERE role = 'admin' AND active = 1 ORDER BY id LIMIT 1").get()?.id ?? null;
}

function runAction(action, { obj, record, user, depth, wf }) {
  const ctx = { obj, record, user };
  const db = getDb();
  switch (action.type) {
    case 'create_task': {
      const title = interpolate(action.title, ctx).slice(0, 300);
      let due = parseDuration(action.dueIn);
      if (action.dueAt) {
        const s = interpolate(action.dueAt, ctx);
        const d = s ? new Date(s.length === 10 ? `${s}T10:00:00` : s) : null;
        if (d && !Number.isNaN(d.getTime())) due = d;
      }
      const assignee = pickAssignee(action.assignTo, record, user);
      db.prepare('INSERT INTO tasks(title, description, due_at, assignee_id, record_id, workflow_id, created_by) VALUES(?, ?, ?, ?, ?, ?, ?)')
        .run(title, interpolate(action.description || '', ctx), due ? due.toISOString() : null, assignee, record.id, wf.id, user?.id ?? null);
      logActivity(record.id, null, 'task', `Task created: ${title}`);
      return `Task "${title}" created`;
    }
    case 'update_field': {
      const value = typeof action.value === 'string' ? interpolate(action.value, ctx) : action.value;
      updateRecord(obj.key, record.id, { [action.field]: value }, { user, depth: depth + 1, byAutomation: true });
      return `Set ${action.field}`;
    }
    case 'add_note': {
      const text = interpolate(action.text, ctx);
      db.prepare('INSERT INTO notes(record_id, user_id, body) VALUES(?, NULL, ?)').run(record.id, text);
      logActivity(record.id, null, 'note', 'Automatic note added');
      return 'Note added';
    }
    case 'create_record': {
      const values = {};
      for (const [k, v] of Object.entries(action.values || {})) values[k] = typeof v === 'string' ? interpolate(v, ctx) : v;
      if (action.linkField) values[action.linkField] = record.id;
      const created = createRecord(action.object, values, { user, depth: depth + 1, ownerId: record.owner_id, byAutomation: true });
      logActivity(record.id, null, 'workflow', `Created ${created.title}`, { object: action.object, id: created.id });
      return `Created ${action.object} #${created.id}`;
    }
    case 'send_email': {
      const to = interpolate(action.to, ctx).trim();
      if (!to) return 'Skipped email: no address';
      const subject = interpolate(action.subject, ctx);
      queueEmail({ to, subject, body: interpolate(action.body || '', ctx), recordId: record.id });
      logActivity(record.id, null, 'email', `Email queued to ${to}: ${subject}`);
      return `Email queued to ${to}`;
    }
    case 'send_webhook': {
      const payload = { workflow: wf.id, object: obj.key, record, sentAt: nowIso() };
      const runNote = `Webhook sent to ${new URL(action.url).host}`;
      // Runs after the request finished: the record may be deleted by then, so logging must never throw.
      const logLater = (msg) => {
        console.error(`[workflow ${wf.id}] ${msg}`);
        try { logActivity(record.id, null, 'workflow', msg); } catch { /* record was deleted */ }
      };
      fetch(action.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(action.headers || {}) },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      })
        .then((r) => { if (!r.ok) logLater(`Webhook failed with status ${r.status}`); })
        .catch((e) => logLater(`Webhook failed: ${e.message}`));
      return runNote;
    }
    default:
      throw new Error(`Unknown action ${action.type}`);
  }
}

function executeWorkflow(wf, obj, record, event, dedupeKey = null) {
  const db = getDb();
  let runId = null;
  if (dedupeKey) {
    const info = db
      .prepare("INSERT OR IGNORE INTO workflow_runs(workflow_id, workflow_name, record_id, trigger, status, dedupe_key) VALUES(?, ?, ?, ?, 'running', ?)")
      .run(wf.id, wf.name, record.id, wf.trigger.type, dedupeKey);
    if (info.changes === 0) return false; // already ran for this record + date
    runId = Number(info.lastInsertRowid);
  }
  const messages = [];
  let status = 'success';
  for (const action of wf.actions) {
    try {
      // Use the latest version of the record for each action.
      const fresh = serialize(getRow(record.id));
      if (!fresh) break;
      messages.push(runAction(action, { obj, record: fresh, user: event.user, depth: event.depth || 0, wf }));
    } catch (e) {
      status = 'failed';
      messages.push(`${action.type} failed: ${e.message}`);
    }
  }
  const message = messages.join(' · ');
  if (runId) {
    db.prepare('UPDATE workflow_runs SET status = ?, message = ? WHERE id = ?').run(status, message, runId);
  } else {
    db.prepare('INSERT INTO workflow_runs(workflow_id, workflow_name, record_id, trigger, status, message) VALUES(?, ?, ?, ?, ?, ?)')
      .run(wf.id, wf.name, record.id, wf.trigger.type, status, message);
  }
  logActivity(record.id, null, 'workflow', `Automation "${wf.name}" ${status === 'success' ? 'ran' : 'failed'}`, { message });
  return true;
}

/** Called by records.js after a record is created or changed. */
export function runEvent(event) {
  if ((event.depth || 0) > MAX_DEPTH) return;
  const cfg = getConfig();
  const obj = cfg.objects.find((o) => o.key === event.object);
  if (!obj) return;
  for (const wf of cfg.workflows) {
    if (!wf.enabled || !wf.trigger || wf.trigger.type === 'date.reached') continue;
    if (!matchesTrigger(wf.trigger, event)) continue;
    const record = serialize(getRow(event.record.id));
    if (!record) continue;
    if (!checkConditions(wf.conditions, record, { obj, record, user: event.user }, event.changes || [])) continue;
    executeWorkflow(wf, obj, record, event);
  }
}

/**
 * Date based workflows. Example: 3 days before "renewal_date", create a task.
 * trigger: { type: "date.reached", object: "policies", field: "renewal_date", offsetDays: -3 }
 * Set "yearly": true to match every year on the same day (birthdays, anniversaries).
 */
export function runScheduledWorkflows(now = new Date()) {
  const cfg = getConfig();
  const db = getDb();
  let ran = 0;
  for (const wf of cfg.workflows) {
    if (!wf.enabled || wf.trigger?.type !== 'date.reached') continue;
    const obj = cfg.objects.find((o) => o.key === wf.trigger.object);
    if (!obj || !obj.fields.some((f) => f.key === wf.trigger.field)) continue;
    // The workflow fires when (date + offsetDays) is today, so the date we look for is today - offsetDays.
    const target = localDate(addDays(now, -(wf.trigger.offsetDays || 0)));
    const field = obj.fields.find((f) => f.key === wf.trigger.field);
    const path = `$.${wf.trigger.field}`;
    // Date-and-time values are stored in UTC, so the local day can differ from the stored day.
    // Look one day either side, then compare the local date in JavaScript.
    const isDateTime = field.type === 'datetime';
    const days = isDateTime ? [-1, 0, 1].map((n) => localDate(addDays(new Date(`${target}T12:00:00`), n))) : [target];
    const rows = wf.trigger.yearly
      ? db.prepare(`SELECT * FROM records WHERE object = ? AND substr(json_extract(data, ?), 6, 5) IN (${days.map(() => '?').join(',')})`).all(obj.key, path, ...days.map((d) => d.slice(5)))
      : db.prepare(`SELECT * FROM records WHERE object = ? AND substr(json_extract(data, ?), 1, 10) IN (${days.map(() => '?').join(',')})`).all(obj.key, path, ...days);
    for (const row of rows) {
      const record = serialize(row);
      if (isDateTime) {
        const local = localDate(new Date(record.data[field.key]));
        if (wf.trigger.yearly ? local.slice(5) !== target.slice(5) : local !== target) continue;
      }
      if (!checkConditions(wf.conditions, record, { obj, record, user: null }, [])) continue;
      const key = `${wf.id}:${record.id}:${wf.trigger.yearly ? target.slice(0, 4) + '-' : ''}${target}`;
      if (executeWorkflow(wf, obj, record, { user: null, depth: 0 }, key)) ran += 1;
    }
  }
  return ran;
}

export function startScheduler() {
  const tick = () => {
    try { runScheduledWorkflows(); } catch (e) { console.error('Scheduler error:', e); }
  };
  setTimeout(tick, 3_000);
  return setInterval(tick, 15 * 60_000);
}
