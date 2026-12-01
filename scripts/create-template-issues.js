// Opens one "good first issue" on GitHub for each open industry in docs/ROADMAP-365.md,
// so new contributors can pick an industry and build its template.
//
// Usage:
//   GITHUB_TOKEN=... node scripts/create-template-issues.js --repo owner/name [--limit 30] [--category Healthcare] [--dry-run]
//
// The token needs "Issues: read and write" on the repository (a fine-grained token is best).
// Industries that already have an issue with the same title are skipped, so it is safe to run again.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const repo = opt('repo', process.env.GITHUB_REPOSITORY);
const limit = Number(opt('limit', 30));
const onlyCategory = opt('category', null);
const dryRun = args.includes('--dry-run');
const token = process.env.GITHUB_TOKEN;

if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
  console.error('Give the repository: --repo owner/name');
  process.exit(1);
}
if (!token && !dryRun) {
  console.error('Set GITHUB_TOKEN (or use --dry-run to only print what would be created).');
  process.exit(1);
}

// Read open rows from the roadmap: | 12 | Pharmacy / medical store | `pharmacy` | ⬜ Open |
const md = fs.readFileSync(path.join(ROOT, 'docs', 'ROADMAP-365.md'), 'utf8');
const open = [];
let category = '';
for (const line of md.split('\n')) {
  const h = line.match(/^## (.+?) \(\d+\/\d+\)/);
  if (h) { category = h[1]; continue; }
  const m = line.match(/^\| \d+ \| (.+?) \| `([a-z0-9-]+)` \| ⬜ Open \|$/);
  if (m && (!onlyCategory || category === onlyCategory)) open.push({ name: m[1], id: m[2], category });
}

const api = async (method, url, body) => {
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'sahaya-crm-roadmap-script',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && res.status !== 422) throw new Error(`${method} ${url} failed: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
};

const LABELS = [
  { name: 'new template', color: '1f883d', description: 'A new industry template' },
  { name: 'good first issue', color: '7057ff', description: 'Good for newcomers' },
  { name: 'help wanted', color: '008672', description: 'Extra attention is needed' },
];

const body = (t) => `Build the **${t.name}** template so these businesses get a ready-made CRM.

**No coding needed.** A template is one JSON file.

1. Read [docs/TEMPLATES.md](../blob/main/docs/TEMPLATES.md) (about 10 minutes).
2. Copy a similar template from [templates/](../tree/main/templates) and save it as \`templates/${t.id}.json\`.
3. Change the lists, fields, stages, automations and sample data to fit a ${t.name.toLowerCase()} business.
4. Check it: \`npm install\` then \`npm run validate-templates ${t.id}\`
5. Update the roadmap: \`npm run roadmap\`
6. Open a pull request. Mention this issue: "Closes #<this issue number>".

**Tips for a great template**
- Track what this business really tracks. Talk to someone who runs one if you can.
- Add 5 to 8 automations that save real time: first response, reminders, renewals, follow-ups, feedback.
- Use plain, easy English and realistic sample data (no real people's details).

Category: ${t.category}

Comment below to say you are working on it, so others pick a different industry. 🙌`;

const existing = new Set();
if (!dryRun) {
  for (const l of LABELS) await api('POST', `/repos/${repo}/labels`, l); // 422 = already exists
  for (let page = 1; page < 20; page += 1) {
    const items = await api('GET', `/repos/${repo}/issues?state=all&per_page=100&page=${page}&labels=new%20template`);
    items.forEach((i) => existing.add(i.title));
    if (items.length < 100) break;
  }
}

let created = 0;
for (const t of open) {
  if (created >= limit) break;
  const title = `[Template] ${t.name} (\`${t.id}\`)`;
  if (existing.has(title)) continue;
  if (dryRun) {
    console.log(`would create: ${title}`);
  } else {
    const issue = await api('POST', `/repos/${repo}/issues`, { title, body: body(t), labels: LABELS.map((l) => l.name) });
    console.log(`created #${issue.number}: ${title}`);
    await new Promise((r) => setTimeout(r, 2000)); // stay well under GitHub's rate limits
  }
  created += 1;
}
console.log(`${dryRun ? 'Would create' : 'Created'} ${created} issue(s). ${open.length} industries are open in the roadmap.`);
