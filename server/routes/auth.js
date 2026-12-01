import { Router } from 'express';
import { getDb, getSetting, setSetting, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import {
  hashPassword, verifyPassword, createSession, destroySession, publicUser,
  checkPasswordRules, checkLoginRate, clearLoginRate,
} from '../auth.js';
import { applyTemplate, getConfig, getWorkspace, listTemplates } from '../workspace.js';

const router = Router();

router.get('/setup/status', (_req, res) => {
  res.json({ setupDone: !!getSetting('setup_done', false) });
});

router.get('/templates', (_req, res) => {
  res.json(listTemplates());
});

// First run: create the admin account, name the business and pick a template.
router.post('/setup', (req, res) => {
  if (getSetting('setup_done', false)) throw new HttpError(400, 'Setup is already done.');
  const { businessName, name, email, password, templateId = 'blank', sampleData = false, currency = 'INR' } = req.body || {};
  if (!businessName?.trim()) throw new HttpError(400, 'Please enter your business name.');
  if (!name?.trim()) throw new HttpError(400, 'Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) throw new HttpError(400, 'Please enter a valid email.');
  checkPasswordRules(password);

  const user = transaction(() => {
    const info = getDb()
      .prepare("INSERT INTO users(name, email, password_hash, role) VALUES(?, ?, ?, 'admin')")
      .run(name.trim(), email.trim().toLowerCase(), hashPassword(password));
    const u = getDb().prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
    setSetting('business_name', businessName.trim());
    setSetting('currency', String(currency).toUpperCase().slice(0, 3));
    applyTemplate(templateId, { sampleData: !!sampleData, user: u });
    setSetting('setup_done', true);
    return u;
  });
  createSession(res, user.id);
  res.json({ user: publicUser(user), workspace: getWorkspace(), config: getConfig() });
});

router.post('/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const key = `${req.ip}:${email}`;
  checkLoginRate(key);
  const user = getDb().prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) throw new HttpError(401, 'Wrong email or password.');
  if (!user.active) throw new HttpError(403, 'This account is turned off. Ask your admin.');
  clearLoginRate(key);
  createSession(res, user.id);
  res.json({ user: publicUser(user) });
});

router.post('/auth/logout', (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

router.get('/auth/me', (req, res) => {
  if (!req.user) return res.json({ user: null, setupDone: !!getSetting('setup_done', false) });
  res.json({ user: publicUser(req.user), workspace: getWorkspace(), config: getConfig(), setupDone: true });
});

export default router;
