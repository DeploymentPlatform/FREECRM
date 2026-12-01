// Checks every template in /templates:
//  1. the config passes schema validation
//  2. it can be applied to an empty database with its sample data
//  3. its dashboard can be computed
// Usage: npm run validate-templates            (all templates)
//        npm run validate-templates real-estate (one template)

import fs from 'node:fs';
import path from 'node:path';
import { openDb, getDb } from '../server/db.js';
import { validateConfig } from '../server/schema.js';
import { applyTemplate, resetConfigCache, TEMPLATES_DIR } from '../server/workspace.js';
import { computeDashboard } from '../server/dashboard.js';
import { hashPassword } from '../server/auth.js';

process.removeAllListeners('warning');

const only = process.argv[2];
const files = fs.readdirSync(TEMPLATES_DIR)
  .filter((f) => f.endsWith('.json') && !f.startsWith('.') && !f.startsWith('_'))
  .filter((f) => !only || f === `${only}.json`);

let failed = 0;
for (const file of files) {
  const id = path.basename(file, '.json');
  const problems = [];
  let t;
  try {
    t = JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR, file), 'utf8'));
  } catch (e) {
    problems.push(`Invalid JSON: ${e.message}`);
  }
  if (t) {
    if (t.id !== id) problems.push(`"id" must be "${id}" (same as the file name).`);
    for (const k of ['name', 'description', 'category', 'icon']) if (!t[k]) problems.push(`Missing "${k}".`);
    problems.push(...validateConfig(t));
  }
  if (!problems.length) {
    try {
      openDb(':memory:');
      resetConfigCache();
      const info = getDb().prepare("INSERT INTO users(name, email, password_hash, role) VALUES('Test', 't@example.com', ?, 'admin')").run(hashPassword('password123'));
      const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
      applyTemplate(id, { sampleData: true, user });
      const dash = computeDashboard(user);
      for (const w of dash.widgets) if (w.error) problems.push(`Dashboard "${w.label}": ${w.error}`);
    } catch (e) {
      problems.push(`Could not load with sample data: ${e.message}${e.details ? `\n      ${e.details.join('\n      ')}` : ''}`);
    }
  }
  if (problems.length) {
    failed += 1;
    console.log(`✗ ${file}`);
    for (const p of problems) console.log(`    - ${p}`);
  } else {
    const objects = t.objects.length;
    const workflows = (t.workflows || []).length;
    const samples = Object.values(t.sampleData || {}).reduce((a, l) => a + l.length, 0);
    console.log(`✓ ${file}  (${objects} objects, ${workflows} workflows, ${samples} sample records)`);
  }
}
console.log(`\n${files.length - failed}/${files.length} templates OK`);
process.exit(failed ? 1 : 0);
