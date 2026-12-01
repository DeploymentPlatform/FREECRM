import { getDb, nowIso, getSetting } from './db.js';
import { HttpError } from './errors.js';
import { getConfig, getObject } from './workspace.js';
import { runEvent } from './workflows.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmpty(v) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

export function serialize(row) {
  if (!row) return null;
  let data = {};
  try { data = JSON.parse(row.data); } catch { /* keep empty */ }
  return {
    id: row.id,
    object: row.object,
    title: row.title,
    stage: row.stage,
    owner_id: row.owner_id,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    data,
  };
}

export function getRow(id) {
  return getDb().prepare('SELECT * FROM records WHERE id = ?').get(id);
}

export function findRecord(objectKey, id) {
  const row = getDb().prepare('SELECT * FROM records WHERE id = ? AND object = ?').get(Number(id), objectKey);
  if (!row) throw new HttpError(404, 'Record not found.');
  return serialize(row);
}

function userName(id) {
  if (!id) return '';
  return getDb().prepare('SELECT name FROM users WHERE id = ?').get(id)?.name || '';
}

/** Human readable text for any field value. Used in activity, CSV and email templates. */
export function displayValue(field, value, obj) {
  if (isEmpty(value)) return '';
  switch (field.type) {
    case 'checkbox': return value ? 'Yes' : 'No';
    case 'currency': return formatMoney(value);
    case 'multiselect': return Array.isArray(value) ? value.join(', ') : String(value);
    case 'relation': return getDb().prepare('SELECT title FROM records WHERE id = ?').get(value)?.title || `#${value}`;
    case 'user': return userName(value);
    case 'stage': {
      const stages = (obj || getConfig().objects.find((o) => o.fields.includes(field)))?.pipeline?.stages || [];
      return stages.find((s) => s.key === value)?.label || String(value);
    }
    default: return String(value);
  }
}

export function formatMoney(value) {
  const currency = getSetting('currency', 'INR');
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value));
  } catch {
    return `${currency} ${value}`;
  }
}

/** Convert raw input (from forms, CSV, API or workflows) into the stored value. */
export function coerceValue(field, raw, obj) {
  if (isEmpty(raw)) return field.type === 'checkbox' ? false : field.type === 'multiselect' ? [] : null;
  const fail = (msg) => { throw new HttpError(400, `${field.label}: ${msg}`); };
  switch (field.type) {
    case 'text': case 'textarea': case 'phone':
      return String(raw).trim().slice(0, field.type === 'textarea' ? 20000 : 1000);
    case 'email': {
      const v = String(raw).trim().toLowerCase();
      if (!EMAIL_RE.test(v)) fail('please enter a valid email address.');
      return v;
    }
    case 'url': {
      let v = String(raw).trim();
      if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
      return v;
    }
    case 'number': case 'currency': case 'percent': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[,\s₹$€£]/g, ''));
      if (!Number.isFinite(n)) fail('please enter a number.');
      return n;
    }
    case 'date': {
      const v = parseDateText(String(raw).trim());
      if (!v) fail('please enter a valid date, like 2026-08-05 or 05/08/2026 (day first).');
      return v;
    }
    case 'datetime': {
      const d = parseDateTimeText(raw);
      if (!d) fail('please enter a valid date and time.');
      return d.toISOString();
    }
    case 'checkbox':
      return raw === true || raw === 1 || ['true', 'yes', '1', 'y', 'on'].includes(String(raw).toLowerCase());
    case 'select': {
      const v = String(raw).trim();
      const match = field.options.find((o) => o.toLowerCase() === v.toLowerCase());
      if (!match) fail(`"${v}" is not one of the options (${field.options.join(', ')}).`);
      return match;
    }
    case 'multiselect': {
      const list = Array.isArray(raw) ? raw : String(raw).split(/[,;|]/);
      const out = [];
      for (const item of list.map((x) => String(x).trim()).filter(Boolean)) {
        const match = field.options.find((o) => o.toLowerCase() === item.toLowerCase());
        if (!match) fail(`"${item}" is not one of the options.`);
        if (!out.includes(match)) out.push(match);
      }
      return out;
    }
    case 'relation': {
      const db = getDb();
      // Text is matched against record titles first (CSV import, "Room 101"), then used as an id.
      if (typeof raw === 'string') {
        const byTitle = db.prepare('SELECT id FROM records WHERE object = ? AND title = ? COLLATE NOCASE').get(field.object, raw.trim());
        if (byTitle) return byTitle.id;
      }
      const id = Number(raw);
      if (Number.isInteger(id) && String(raw).trim() !== '') {
        const row = db.prepare('SELECT id FROM records WHERE id = ? AND object = ?').get(id, field.object);
        if (row) return id;
      }
      fail(typeof raw === 'string' ? `no ${field.object} named "${raw}".` : 'the linked record does not exist.');
    }
    case 'user': {
      const db = getDb();
      const id = Number(raw);
      const row = Number.isInteger(id)
        ? db.prepare('SELECT id FROM users WHERE id = ?').get(id)
        : db.prepare('SELECT id FROM users WHERE email = ? OR name = ? COLLATE NOCASE').get(String(raw).trim(), String(raw).trim());
      if (!row) fail('user not found.');
      return row.id;
    }
    case 'stage': {
      const stages = obj.pipeline?.stages || [];
      const v = String(raw).trim();
      const match = stages.find((s) => s.key === v || s.label.toLowerCase() === v.toLowerCase());
      if (!match) fail(`"${v}" is not a stage.`);
      return match.key;
    }
    default:
      return raw;
  }
}

const pad2 = (n) => String(n).padStart(2, '0');

/** A real calendar date as YYYY-MM-DD, or null (rejects 2026-02-30). */
function ymd(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/**
 * Dates are read as YYYY-MM-DD, or day first (DD/MM/YYYY, DD-MM-YY, DD.MM.YYYY) as used in India,
 * the UK and most of the world. Text with a month name ("5 Aug 2026") also works.
 */
export function parseDateText(s) {
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T\s])/);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) return ymd(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]));
  if (!/[a-z]/i.test(s)) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : localDate(d);
}

function parseDateTimeText(raw) {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();
  // Day-first date with a time, in the server's time zone: 05/08/2026 14:30
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    if (!ymd(Number(m[3]), Number(m[2]), Number(m[1]))) return null;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] || 0));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(s)) return null; // ambiguous, do not guess US order
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function localDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sameValue(a, b) {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function buildData(obj, input, existing) {
  const data = { ...(existing || {}) };
  for (const field of obj.fields) {
    if (Object.prototype.hasOwnProperty.call(input, field.key)) {
      // A value sent back unchanged is kept as it is, so old records stay editable after
      // an option, stage or field type was changed in Customize.
      if (existing && sameValue(input[field.key], existing[field.key])) continue;
      data[field.key] = coerceValue(field, input[field.key], obj);
    } else if (!existing && field.default !== undefined) {
      data[field.key] = coerceValue(field, field.default, obj);
    }
  }
  const stageField = obj.fields.find((f) => f.type === 'stage');
  if (stageField && isEmpty(data[stageField.key]) && obj.pipeline?.stages?.length) {
    data[stageField.key] = obj.pipeline.stages[0].key;
  }
  const missing = obj.fields.filter((f) => f.required && isEmpty(data[f.key]) && f.type !== 'checkbox').map((f) => f.label);
  if (missing.length) throw new HttpError(400, `Please fill in: ${missing.join(', ')}.`);
  const primary = obj.fields.find((f) => f.key === obj.primaryField);
  const title = primary ? displayValue(primary, data[primary.key], obj) : '';
  return { data, title: title || `${obj.label} (no name)`, stage: stageField ? data[stageField.key] : null };
}

export function logActivity(recordId, userId, type, message, meta) {
  getDb()
    .prepare('INSERT INTO activities(record_id, user_id, type, message, meta) VALUES(?, ?, ?, ?, ?)')
    .run(recordId, userId || null, type, message, meta ? JSON.stringify(meta) : null);
}

function resolveOwner(input, fallback) {
  if (input.owner_id === undefined) return fallback;
  if (input.owner_id === null || input.owner_id === '') return null;
  const id = Number(input.owner_id);
  const row = getDb().prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!row) throw new HttpError(400, 'Owner not found.');
  return id;
}

export function createRecord(objectKey, input = {}, opts = {}) {
  const { user = null, skipWorkflows = false, depth = 0, ownerId, byAutomation = false } = opts;
  const obj = getObject(objectKey);
  const { data, title, stage } = buildData(obj, input, null);
  const owner = resolveOwner(input, ownerId !== undefined ? ownerId : user?.id ?? null);
  const now = nowIso();
  const info = getDb()
    .prepare('INSERT INTO records(object, title, stage, data, owner_id, created_by, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)')
    .run(obj.key, title, stage, JSON.stringify(data), owner, user?.id ?? null, now, now);
  const id = Number(info.lastInsertRowid);
  logActivity(id, byAutomation ? null : user?.id, 'created', `${obj.label} created${user && !byAutomation ? '' : ' by automation'}`);
  const record = serialize(getRow(id));
  if (!skipWorkflows) runEvent({ type: 'record.created', object: obj.key, record, user, depth });
  return serialize(getRow(id));
}

export function updateRecord(objectKey, id, input = {}, opts = {}) {
  const { user = null, skipWorkflows = false, depth = 0, byAutomation = false } = opts;
  const actorId = byAutomation ? null : user?.id;
  const obj = getObject(objectKey);
  const before = findRecord(objectKey, id);
  const { data, title, stage } = buildData(obj, input, before.data);
  const owner = resolveOwner(input, before.owner_id);

  const changes = [];
  for (const field of obj.fields) {
    const a = before.data[field.key];
    const b = data[field.key];
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null) && !(isEmpty(a) && isEmpty(b))) {
      changes.push({ field: field.key, label: field.label, from: displayValue(field, a, obj), to: displayValue(field, b, obj), type: field.type });
    }
  }
  const ownerChanged = owner !== before.owner_id;
  if (changes.length === 0 && !ownerChanged) return before;

  getDb()
    .prepare('UPDATE records SET title = ?, stage = ?, data = ?, owner_id = ?, updated_at = ? WHERE id = ?')
    .run(title, stage, JSON.stringify(data), owner, nowIso(), before.id);

  const stageChange = changes.find((c) => c.type === 'stage');
  const other = changes.filter((c) => c.type !== 'stage');
  if (stageChange) logActivity(before.id, actorId, 'stage', `Moved from ${stageChange.from || '—'} to ${stageChange.to}`, { from: before.stage, to: stage });
  if (other.length) logActivity(before.id, actorId, 'updated', `Updated ${other.map((c) => c.label).join(', ')}`, { changes: other });
  if (ownerChanged) logActivity(before.id, actorId, 'updated', `Owner changed to ${userName(owner) || 'nobody'}`);

  const record = serialize(getRow(before.id));
  if (!skipWorkflows) {
    const changedKeys = changes.map((c) => c.field);
    runEvent({ type: 'record.updated', object: obj.key, record, before, changes: changedKeys, user, depth });
    if (stageChange) runEvent({ type: 'stage.changed', object: obj.key, record, before, from: before.stage, to: stage, changes: changedKeys, user, depth });
  }
  return serialize(getRow(before.id));
}

export function deleteRecord(objectKey, id) {
  const rec = findRecord(objectKey, id);
  const db = getDb();
  // Clear links that point to this record from other records.
  for (const obj of getConfig().objects) {
    for (const f of obj.fields.filter((x) => x.type === 'relation' && x.object === objectKey)) {
      const rows = db.prepare(`SELECT id, data FROM records WHERE object = ? AND json_extract(data, '$.${f.key}') = ?`).all(obj.key, rec.id);
      for (const r of rows) {
        const d = JSON.parse(r.data);
        d[f.key] = null;
        db.prepare('UPDATE records SET data = ? WHERE id = ?').run(JSON.stringify(d), r.id);
      }
    }
  }
  db.prepare('DELETE FROM records WHERE id = ?').run(rec.id);
  return rec;
}

/** Records in other objects that link to this record through a relation field. */
export function relatedRecords(objectKey, id) {
  const db = getDb();
  const out = [];
  for (const obj of getConfig().objects) {
    for (const f of obj.fields.filter((x) => x.type === 'relation' && x.object === objectKey)) {
      const rows = db
        .prepare(`SELECT * FROM records WHERE object = ? AND json_extract(data, '$.${f.key}') = ? ORDER BY updated_at DESC LIMIT 100`)
        .all(obj.key, Number(id));
      out.push({ object: obj.key, field: f.key, label: `${obj.pluralLabel} (${f.label})`, items: rows.map(serialize) });
    }
  }
  return out;
}
