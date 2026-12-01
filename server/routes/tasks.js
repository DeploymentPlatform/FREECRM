import { Router } from 'express';
import { getDb, nowIso } from '../db.js';
import { HttpError } from '../errors.js';
import { logActivity } from '../records.js';

const router = Router();

const SELECT = `SELECT t.*, u.name AS assignee_name, r.title AS record_title, r.object AS record_object
  FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id LEFT JOIN records r ON r.id = t.record_id`;

function getTask(id) {
  const t = getDb().prepare(`${SELECT} WHERE t.id = ?`).get(Number(id));
  if (!t) throw new HttpError(404, 'Task not found.');
  return t;
}

function parseDue(v) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Due date is not valid.');
  return d.toISOString();
}

function checkUser(id) {
  if (id === undefined) return undefined;
  if (id === null || id === '') return null;
  const u = getDb().prepare('SELECT id FROM users WHERE id = ?').get(Number(id));
  if (!u) throw new HttpError(400, 'Assignee not found.');
  return u.id;
}

router.get('/tasks', (req, res) => {
  const where = [];
  const params = [];
  if (req.query.scope !== 'all') { where.push('t.assignee_id = ?'); params.push(req.user.id); }
  if (req.query.status === 'done') where.push('t.done = 1');
  else if (req.query.status !== 'all') where.push('t.done = 0');
  if (req.query.record_id) { where.push('t.record_id = ?'); params.push(Number(req.query.record_id)); }
  const sql = `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY t.done, (t.due_at IS NULL), t.due_at, t.id DESC LIMIT 500`;
  res.json(getDb().prepare(sql).all(...params));
});

router.post('/tasks', (req, res) => {
  const { title, description = '', due_at, assignee_id, record_id } = req.body || {};
  if (!String(title || '').trim()) throw new HttpError(400, 'Task title is required.');
  let recordId = null;
  if (record_id) {
    const r = getDb().prepare('SELECT id FROM records WHERE id = ?').get(Number(record_id));
    if (!r) throw new HttpError(400, 'Linked record not found.');
    recordId = r.id;
  }
  const info = getDb()
    .prepare('INSERT INTO tasks(title, description, due_at, assignee_id, record_id, created_by) VALUES(?, ?, ?, ?, ?, ?)')
    .run(String(title).trim().slice(0, 300), String(description), parseDue(due_at) ?? null, checkUser(assignee_id) ?? req.user.id, recordId, req.user.id);
  if (recordId) logActivity(recordId, req.user.id, 'task', `Task created: ${String(title).trim()}`);
  res.status(201).json(getTask(info.lastInsertRowid));
});

router.patch('/tasks/:id', (req, res) => {
  const task = getTask(req.params.id);
  const b = req.body || {};
  const next = {
    title: b.title !== undefined ? String(b.title).trim().slice(0, 300) : task.title,
    description: b.description !== undefined ? String(b.description) : task.description,
    due_at: b.due_at !== undefined ? parseDue(b.due_at) : task.due_at,
    assignee_id: b.assignee_id !== undefined ? checkUser(b.assignee_id) : task.assignee_id,
    done: b.done !== undefined ? (b.done ? 1 : 0) : task.done,
  };
  if (!next.title) throw new HttpError(400, 'Task title is required.');
  const doneAt = next.done && !task.done ? nowIso() : next.done ? task.done_at : null;
  getDb()
    .prepare('UPDATE tasks SET title = ?, description = ?, due_at = ?, assignee_id = ?, done = ?, done_at = ? WHERE id = ?')
    .run(next.title, next.description, next.due_at, next.assignee_id, next.done, doneAt, task.id);
  if (task.record_id && next.done && !task.done) logActivity(task.record_id, req.user.id, 'task', `Task done: ${next.title}`);
  res.json(getTask(task.id));
});

router.delete('/tasks/:id', (req, res) => {
  const task = getTask(req.params.id);
  getDb().prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
  res.json({ ok: true });
});

export default router;
