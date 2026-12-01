import { Router } from 'express';
import { getDb, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { getConfig, getObject } from '../workspace.js';
import {
  createRecord, updateRecord, deleteRecord, findRecord, serialize, relatedRecords,
  displayValue, logActivity,
} from '../records.js';
import { toCsv, parseCsv } from '../csv.js';

const router = Router();

/** Titles for every record that the given records link to, so the UI can show names instead of ids. */
function collectRefs(obj, records) {
  const ids = new Set();
  for (const f of obj.fields.filter((x) => x.type === 'relation')) {
    for (const r of records) if (r.data[f.key]) ids.add(Number(r.data[f.key]));
  }
  if (!ids.size) return {};
  const list = [...ids];
  const rows = getDb().prepare(`SELECT id, title, object FROM records WHERE id IN (${list.map(() => '?').join(',')})`).all(...list);
  return Object.fromEntries(rows.map((r) => [r.id, { title: r.title, object: r.object }]));
}

function buildListQuery(obj, query) {
  const where = ['object = ?'];
  const params = [obj.key];
  const q = String(query.q || '').trim();
  if (q) {
    where.push('(title LIKE ? OR data LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (query.stage) { where.push('stage = ?'); params.push(String(query.stage)); }
  if (query.owner === 'me' && query._userId) { where.push('owner_id = ?'); params.push(query._userId); }
  else if (query.owner && Number(query.owner)) { where.push('owner_id = ?'); params.push(Number(query.owner)); }
  for (const [k, v] of Object.entries(query)) {
    if (!k.startsWith('f.')) continue;
    const field = obj.fields.find((f) => f.key === k.slice(2));
    if (!field || v === '') continue;
    if (field.type === 'multiselect') {
      where.push(`EXISTS (SELECT 1 FROM json_each(records.data, '$.${field.key}') WHERE value = ?)`);
      params.push(String(v));
    } else if (field.type === 'checkbox') {
      where.push(`json_extract(data, '$.${field.key}') = ?`);
      params.push(v === 'true' ? 1 : 0);
    } else {
      where.push(`CAST(json_extract(data, '$.${field.key}') AS TEXT) = ?`);
      params.push(String(v));
    }
  }
  return { where: where.join(' AND '), params };
}

function orderBy(obj, sort, dir) {
  const d = dir === 'asc' ? 'ASC' : 'DESC';
  if (['title', 'created_at', 'updated_at'].includes(sort)) return `${sort} ${d}`;
  const field = obj.fields.find((f) => f.key === sort);
  if (field) return `json_extract(data, '$.${field.key}') ${d}, id DESC`;
  return 'updated_at DESC';
}

router.get('/records/:object', (req, res) => {
  const obj = getObject(req.params.object);
  const limit = Math.min(Math.max(Math.trunc(Number(req.query.limit)) || 200, 1), 1000);
  const offset = Math.max(Math.trunc(Number(req.query.offset)) || 0, 0);
  const { where, params } = buildListQuery(obj, { ...req.query, _userId: req.user.id });
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) AS n FROM records WHERE ${where}`).get(...params).n;
  const rows = db
    .prepare(`SELECT * FROM records WHERE ${where} ORDER BY ${orderBy(obj, req.query.sort, req.query.dir)} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  const items = rows.map(serialize);
  res.json({ items, total, refs: collectRefs(obj, items) });
});

router.get('/records/:object/export', (req, res) => {
  const obj = getObject(req.params.object);
  const { where, params } = buildListQuery(obj, { ...req.query, _userId: req.user.id });
  const rows = getDb().prepare(`SELECT * FROM records WHERE ${where} ORDER BY id`).all(...params).map(serialize);
  const users = Object.fromEntries(getDb().prepare('SELECT id, name FROM users').all().map((u) => [u.id, u.name]));
  const header = ['ID', ...obj.fields.map((f) => f.label), 'Owner', 'Created at'];
  const body = rows.map((r) => [r.id, ...obj.fields.map((f) => displayValue(f, r.data[f.key], obj)), users[r.owner_id] || '', r.created_at]);
  res.setHeader('content-type', 'text/csv; charset=utf-8');
  res.setHeader('content-disposition', `attachment; filename="${obj.key}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`﻿${toCsv([header, ...body])}`);
});

router.post('/records/:object/import', (req, res) => {
  const obj = getObject(req.params.object);
  const rows = parseCsv(req.body?.csv || '');
  if (rows.length < 2) throw new HttpError(400, 'The CSV file needs a header row and at least one data row.');
  if (rows.length > 5001) throw new HttpError(400, 'Please import at most 5000 rows at a time.');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const map = header.map((h) => obj.fields.find((f) => f.key === h || f.label.toLowerCase() === h)?.key || null);
  if (!map.some(Boolean)) throw new HttpError(400, `No columns match. Use these column names: ${obj.fields.map((f) => f.label).join(', ')}.`);
  const runWorkflows = !!req.body?.runWorkflows;
  let created = 0;
  const errors = [];
  transaction(() => {
    rows.slice(1).forEach((cells, i) => {
      const values = {};
      map.forEach((key, col) => { if (key && cells[col] !== undefined && cells[col] !== '') values[key] = cells[col]; });
      try {
        createRecord(obj.key, values, { user: req.user, skipWorkflows: !runWorkflows });
        created += 1;
      } catch (e) {
        if (e.status !== 400) throw e;
        errors.push({ row: i + 2, message: e.message });
      }
    });
  });
  res.json({ created, errors: errors.slice(0, 100), errorCount: errors.length, ignoredColumns: rows[0].filter((_, i) => !map[i]) });
});

router.post('/records/:object', (req, res) => {
  const rec = createRecord(req.params.object, req.body || {}, { user: req.user });
  res.status(201).json(rec);
});

router.get('/records/:object/:id', (req, res) => {
  const obj = getObject(req.params.object);
  const record = findRecord(obj.key, req.params.id);
  const db = getDb();
  const related = relatedRecords(obj.key, record.id);
  const activities = db
    .prepare('SELECT a.*, u.name AS user_name FROM activities a LEFT JOIN users u ON u.id = a.user_id WHERE a.record_id = ? ORDER BY a.id DESC LIMIT 200')
    .all(record.id)
    .map((a) => ({ ...a, meta: a.meta ? JSON.parse(a.meta) : null }));
  const notes = db
    .prepare('SELECT n.*, u.name AS user_name FROM notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.record_id = ? ORDER BY n.id DESC')
    .all(record.id);
  const tasks = db
    .prepare('SELECT t.*, u.name AS assignee_name FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id WHERE t.record_id = ? ORDER BY t.done, (t.due_at IS NULL), t.due_at')
    .all(record.id);
  res.json({ record, refs: collectRefs(obj, [record]), related, activities, notes, tasks });
});

router.patch('/records/:object/:id', (req, res) => {
  res.json(updateRecord(req.params.object, req.params.id, req.body || {}, { user: req.user }));
});

router.delete('/records/:object/:id', (req, res) => {
  deleteRecord(req.params.object, req.params.id);
  res.json({ ok: true });
});

router.post('/records/:object/:id/notes', (req, res) => {
  const record = findRecord(req.params.object, req.params.id);
  const body = String(req.body?.body || '').trim();
  if (!body) throw new HttpError(400, 'Note is empty.');
  const info = getDb().prepare('INSERT INTO notes(record_id, user_id, body) VALUES(?, ?, ?)').run(record.id, req.user.id, body.slice(0, 20000));
  logActivity(record.id, req.user.id, 'note', 'Added a note');
  res.status(201).json(getDb().prepare('SELECT n.*, ? AS user_name FROM notes n WHERE id = ?').get(req.user.name, Number(info.lastInsertRowid)));
});

router.delete('/notes/:id', (req, res) => {
  const note = getDb().prepare('SELECT * FROM notes WHERE id = ?').get(Number(req.params.id));
  if (!note) throw new HttpError(404, 'Note not found.');
  if (note.user_id !== req.user.id && req.user.role !== 'admin') throw new HttpError(403, 'You can only delete your own notes.');
  getDb().prepare('DELETE FROM notes WHERE id = ?').run(note.id);
  res.json({ ok: true });
});

// Small list of {id, title} used by relation pickers.
router.get('/lookup/:object', (req, res) => {
  const obj = getObject(req.params.object);
  const q = String(req.query.q || '').trim();
  const rows = q
    ? getDb().prepare('SELECT id, title FROM records WHERE object = ? AND title LIKE ? ORDER BY title LIMIT 20').all(obj.key, `%${q}%`)
    : getDb().prepare('SELECT id, title FROM records WHERE object = ? ORDER BY updated_at DESC LIMIT 20').all(obj.key);
  res.json(rows);
});

router.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json([]);
  const objects = new Map(getConfig().objects.map((o) => [o.key, o]));
  const rows = getDb()
    .prepare('SELECT id, title, object, stage FROM records WHERE title LIKE ? OR data LIKE ? ORDER BY updated_at DESC LIMIT 30')
    .all(`%${q}%`, `%${q}%`);
  res.json(rows.filter((r) => objects.has(r.object)).map((r) => ({
    ...r,
    objectLabel: objects.get(r.object).label,
    icon: objects.get(r.object).icon,
  })));
});

export default router;
