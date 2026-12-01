import { Router } from 'express';
import { getDb, setSetting } from '../db.js';
import { HttpError } from '../errors.js';
import { requireAdmin, hashPassword, publicUser, checkPasswordRules, createApiToken } from '../auth.js';
import { getConfig, saveConfig, getWorkspace, applyTemplate, getTemplate } from '../workspace.js';
import { validateConfig } from '../schema.js';
import { computeDashboard } from '../dashboard.js';
import { runScheduledWorkflows } from '../workflows.js';

const router = Router();

// ----- workspace config -----

router.get('/config', (_req, res) => {
  res.json({ workspace: getWorkspace(), config: getConfig() });
});

router.put('/config', requireAdmin, (req, res) => {
  const config = saveConfig(req.body?.config);
  res.json({ workspace: getWorkspace(), config });
});

router.post('/config/validate', requireAdmin, (req, res) => {
  res.json({ errors: validateConfig(req.body?.config) });
});

router.post('/config/apply-template', requireAdmin, (req, res) => {
  const config = applyTemplate(String(req.body?.templateId || ''), { sampleData: !!req.body?.sampleData, user: req.user });
  res.json({ workspace: getWorkspace(), config });
});

router.get('/templates/:id', (req, res) => {
  res.json(getTemplate(req.params.id));
});

router.put('/settings', requireAdmin, (req, res) => {
  const { businessName, currency } = req.body || {};
  if (businessName !== undefined) {
    if (!String(businessName).trim()) throw new HttpError(400, 'Business name cannot be empty.');
    setSetting('business_name', String(businessName).trim().slice(0, 120));
  }
  if (currency !== undefined) {
    if (!/^[A-Za-z]{3}$/.test(currency)) throw new HttpError(400, 'Currency must be a 3 letter code like INR or USD.');
    setSetting('currency', String(currency).toUpperCase());
  }
  res.json({ workspace: getWorkspace() });
});

// ----- dashboard -----

router.get('/dashboard', (req, res) => {
  res.json(computeDashboard(req.user));
});

// ----- users -----

router.get('/users', (_req, res) => {
  res.json(getDb().prepare('SELECT * FROM users ORDER BY active DESC, name').all().map(publicUser));
});

router.post('/users', requireAdmin, (req, res) => {
  const { name, email, password, role = 'member' } = req.body || {};
  if (!String(name || '').trim()) throw new HttpError(400, 'Name is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) throw new HttpError(400, 'Please enter a valid email.');
  if (!['admin', 'member'].includes(role)) throw new HttpError(400, 'Role must be admin or member.');
  checkPasswordRules(password);
  const exists = getDb().prepare('SELECT id FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
  if (exists) throw new HttpError(400, 'A user with this email already exists.');
  const info = getDb()
    .prepare('INSERT INTO users(name, email, password_hash, role) VALUES(?, ?, ?, ?)')
    .run(String(name).trim(), String(email).trim().toLowerCase(), hashPassword(password), role);
  res.status(201).json(publicUser(getDb().prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid))));
});

router.patch('/users/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const isSelf = id === req.user.id;
  const isAdmin = req.user.role === 'admin';
  if (!isSelf && !isAdmin) throw new HttpError(403, 'Only admins can change other users.');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) throw new HttpError(404, 'User not found.');
  const { name, role, active, password } = req.body || {};
  const adminCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").get().n;
  if (role !== undefined) {
    if (!isAdmin) throw new HttpError(403, 'Only admins can change roles.');
    if (!['admin', 'member'].includes(role)) throw new HttpError(400, 'Role must be admin or member.');
    if (user.role === 'admin' && role !== 'admin' && adminCount <= 1) throw new HttpError(400, 'You need at least one admin.');
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  }
  if (active !== undefined) {
    if (!isAdmin) throw new HttpError(403, 'Only admins can turn accounts on or off.');
    if (isSelf && !active) throw new HttpError(400, 'You cannot turn off your own account.');
    if (user.role === 'admin' && !active && adminCount <= 1) throw new HttpError(400, 'You need at least one admin.');
    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
    if (!active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  if (name !== undefined) {
    if (!String(name).trim()) throw new HttpError(400, 'Name is required.');
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(String(name).trim(), id);
  }
  if (password !== undefined) {
    checkPasswordRules(password);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), id);
  }
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)));
});

// ----- API tokens -----

router.get('/tokens', requireAdmin, (_req, res) => {
  res.json(getDb().prepare('SELECT t.id, t.name, t.prefix, t.scope, t.last_used_at, t.created_at, u.name AS user_name FROM api_tokens t JOIN users u ON u.id = t.user_id ORDER BY t.id DESC').all());
});

router.post('/tokens', requireAdmin, (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) throw new HttpError(400, 'Give the token a name, for example "Website form".');
  res.status(201).json(createApiToken(req.user.id, name.slice(0, 80), req.body?.scope || 'create'));
});

router.delete('/tokens/:id', requireAdmin, (req, res) => {
  getDb().prepare('DELETE FROM api_tokens WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ----- logs -----

router.get('/logs/workflows', requireAdmin, (_req, res) => {
  res.json(getDb().prepare(`SELECT w.*, r.title AS record_title, r.object AS record_object FROM workflow_runs w
    LEFT JOIN records r ON r.id = w.record_id ORDER BY w.id DESC LIMIT 300`).all());
});

router.get('/logs/outbox', requireAdmin, (_req, res) => {
  res.json(getDb().prepare('SELECT * FROM outbox ORDER BY id DESC LIMIT 300').all());
});

router.post('/workflows/run-scheduled', requireAdmin, (_req, res) => {
  res.json({ ran: runScheduledWorkflows() });
});

export default router;
