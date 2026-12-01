import crypto from 'node:crypto';
import { getDb, nowIso } from './db.js';
import { HttpError } from './errors.js';

const SESSION_COOKIE = 'sahaya_session';
const SESSION_DAYS = 30;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function checkPasswordRules(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'Password must be at least 8 characters.');
  }
}

export function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, created_at: u.created_at };
}

export function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  getDb().prepare('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?, ?, ?)').run(sha256(token), userId, expires.toISOString());
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    expires,
    path: '/',
  });
}

export function destroySession(req, res) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export const TOKEN_SCOPES = ['create', 'full'];

export function createApiToken(userId, name, scope = 'full') {
  if (!TOKEN_SCOPES.includes(scope)) throw new HttpError(400, 'Unknown token access level.');
  const token = `sk_${crypto.randomBytes(24).toString('base64url')}`;
  const info = getDb()
    .prepare('INSERT INTO api_tokens(name, token_hash, prefix, user_id, scope) VALUES(?, ?, ?, ?, ?)')
    .run(name, sha256(token), token.slice(0, 8), userId, scope);
  return { id: Number(info.lastInsertRowid), token, scope };
}

/**
 * "Add records only" tokens are safe to use in website forms: they can create records
 * (automations still run) but cannot read, change or delete anything.
 */
export function tokenScopeGuard(req, _res, next) {
  if (req.authKind !== 'token' || req.tokenScope === 'full') return next();
  const allowed = (req.method === 'POST' && /^\/records\/[a-z][a-z0-9_]*\/?$/.test(req.path))
    || (req.method === 'GET' && req.path === '/health');
  if (!allowed) return next(new HttpError(403, 'This API token can only add new records (POST /api/records/{list}).'));
  next();
}

/** Attach req.user from the session cookie or a Bearer API token. */
export function loadUser(req, _res, next) {
  const db = getDb();
  req.user = null;
  req.authKind = null;
  req.tokenScope = null;
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const row = db.prepare('SELECT * FROM api_tokens WHERE token_hash = ?').get(sha256(auth.slice(7).trim()));
    if (row) {
      const user = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(row.user_id);
      if (user) {
        req.user = user;
        req.authKind = 'token';
        req.tokenScope = row.scope || 'full';
        db.prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').run(nowIso(), row.id);
      }
    }
    return next();
  }
  const token = readCookie(req, SESSION_COOKIE);
  if (token) {
    const row = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha256(token));
    if (row && row.expires_at > nowIso()) {
      const user = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(row.user_id);
      if (user) { req.user = user; req.authKind = 'session'; }
    }
  }
  next();
}

/**
 * Cookie based requests that change data must send the X-Sahaya-Client header.
 * Other websites cannot add custom headers to cross-site requests, so this
 * blocks CSRF attacks. API token requests are not affected.
 */
export function csrfGuard(req, _res, next) {
  const safe = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (!safe && req.authKind !== 'token' && req.headers['x-sahaya-client'] !== 'web') {
    return next(new HttpError(403, 'Missing X-Sahaya-Client header.'));
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in.'));
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in.'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Only admins can do this.'));
  next();
}

// Very small in-memory limiter for login attempts.
const attempts = new Map();
export function checkLoginRate(key) {
  const now = Date.now();
  const windowMs = 15 * 60_000;
  const list = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= 10) throw new HttpError(429, 'Too many login attempts. Try again in 15 minutes.');
  list.push(now);
  attempts.set(key, list);
}
export function clearLoginRate(key) { attempts.delete(key); }
