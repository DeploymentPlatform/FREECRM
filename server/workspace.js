import fs from 'node:fs';
import path from 'node:path';
import { getSetting, setSetting, transaction, rollbackHooks } from './db.js';
import { normalizeConfig, validateConfig } from './schema.js';
import { HttpError } from './errors.js';
import { createRecord, updateRecord } from './records.js';

export const TEMPLATES_DIR = process.env.TEMPLATES_DIR || path.resolve(import.meta.dirname, '..', 'templates');

let cache = null;

const EMPTY_CONFIG = { objects: [], workflows: [], dashboard: [] };

export function getConfig() {
  if (!cache) cache = normalizeConfig(getSetting('config', EMPTY_CONFIG));
  return cache;
}

export function resetConfigCache() { cache = null; }
rollbackHooks.add(resetConfigCache);

/** Validate and store a new workspace config. Throws a 400 error with details if invalid. */
export function saveConfig(input) {
  const errors = validateConfig(input);
  if (errors.length) throw new HttpError(400, 'The configuration has problems. Please fix them and try again.', errors);
  const cfg = normalizeConfig(input);
  delete cfg.sampleData;
  setSetting('config', cfg);
  cache = cfg;
  return cfg;
}

export function getObject(key) {
  const obj = getConfig().objects.find((o) => o.key === key);
  if (!obj) throw new HttpError(404, `Unknown object "${key}".`);
  return obj;
}

export function getWorkspace() {
  return {
    name: getSetting('business_name', 'My Business'),
    currency: getSetting('currency', 'INR'),
    templateId: getSetting('template_id', null),
    setupDone: !!getSetting('setup_done', false),
  };
}

function readTemplateFile(file) {
  try {
    const t = JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR, file), 'utf8'));
    if (!t.id) t.id = path.basename(file, '.json');
    return t;
  } catch (e) {
    console.warn(`Skipping template ${file}: ${e.message}`);
    return null;
  }
}

export function listTemplates() {
  if (!fs.existsSync(TEMPLATES_DIR)) return [];
  return fs.readdirSync(TEMPLATES_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('.') && !f.startsWith('_'))
    .map(readTemplateFile)
    .filter(Boolean)
    .map((t) => ({
      id: t.id,
      name: t.name || t.id,
      description: t.description || '',
      category: t.category || 'Other',
      icon: t.icon || '📦',
      objects: (t.objects || []).map((o) => o.pluralLabel || o.label || o.key),
      workflowCount: (t.workflows || []).length,
    }))
    .sort((a, b) => (a.id === 'blank' ? -1 : b.id === 'blank' ? 1 : a.name.localeCompare(b.name)));
}

export function getTemplate(id) {
  if (!/^[a-z0-9-]+$/.test(id || '')) throw new HttpError(400, 'Invalid template id.');
  const file = `${id}.json`;
  if (!fs.existsSync(path.join(TEMPLATES_DIR, file))) throw new HttpError(404, `Template "${id}" not found.`);
  const t = readTemplateFile(file);
  if (!t) throw new HttpError(500, `Template "${id}" could not be read.`);
  return t;
}

/**
 * Replace the workspace config with a template.
 * Existing records are kept (fields that no longer exist are simply hidden).
 */
export function applyTemplate(id, { sampleData = false, user = null } = {}) {
  const t = getTemplate(id);
  return transaction(() => {
    saveConfig(t);
    setSetting('template_id', t.id);
    if (t.currency && !getSetting('currency')) setSetting('currency', t.currency);
    if (sampleData && t.sampleData) insertSampleData(t, user);
    return getConfig();
  });
}

/**
 * Sample records can point at each other:
 *   { "_ref": "p1", "name": "Green Villa" }  and later  { "property": "@p1" }
 */
function insertSampleData(template, user) {
  const refs = new Map();
  const pending = []; // links to records that were not created yet
  const known = new Set();
  for (const list of Object.values(template.sampleData)) for (const s of list) if (s._ref) known.add(s._ref);

  for (const obj of sortByDependencies(getConfig().objects)) {
    for (const sample of template.sampleData[obj.key] || []) {
      const { _ref, ...values } = sample;
      const later = {};
      for (const [k, v] of Object.entries(values)) {
        if (typeof v === 'string' && v.startsWith('@')) {
          const name = v.slice(1);
          if (!known.has(name)) throw new HttpError(400, `sampleData: "${v}" does not match any "_ref".`);
          if (refs.has(name)) values[k] = refs.get(name);
          else {
            later[k] = name;
            delete values[k];
          }
        }
      }
      const rec = createRecord(obj.key, values, { user, skipWorkflows: true });
      if (_ref) refs.set(_ref, rec.id);
      if (Object.keys(later).length) pending.push({ obj, id: rec.id, later });
    }
  }
  for (const { obj, id, later } of pending) {
    const values = Object.fromEntries(Object.entries(later).map(([k, name]) => [k, refs.get(name)]));
    updateRecord(obj.key, id, values, { user, skipWorkflows: true });
  }
}

/** Objects that others link to come first, so sample links can be filled in directly. */
function sortByDependencies(objects) {
  const result = [];
  const visiting = new Set();
  const done = new Set();
  const byKey = new Map(objects.map((o) => [o.key, o]));
  const visit = (obj) => {
    if (done.has(obj.key) || visiting.has(obj.key)) return;
    visiting.add(obj.key);
    for (const f of obj.fields) if (f.type === 'relation' && f.object !== obj.key && byKey.has(f.object)) visit(byKey.get(f.object));
    visiting.delete(obj.key);
    done.add(obj.key);
    result.push(obj);
  };
  objects.forEach(visit);
  return result;
}
