import { getDb } from './db.js';
import { getConfig } from './workspace.js';
import { serialize, displayValue } from './records.js';
import { checkConditions } from './workflows.js';

function recordsOf(objectKey) {
  return getDb().prepare('SELECT * FROM records WHERE object = ?').all(objectKey).map(serialize);
}

export function computeWidget(widget) {
  const cfg = getConfig();
  const obj = cfg.objects.find((o) => o.key === widget.object);
  if (!obj) return { ...widget, error: 'Object not found' };
  const all = recordsOf(obj.key);
  const rows = widget.filter?.length ? all.filter((r) => checkConditions(widget.filter, r, { obj, record: r, user: null }, [])) : all;
  const field = obj.fields.find((f) => f.key === widget.field);
  const base = { label: widget.label, type: widget.type, object: obj.key, objectLabel: obj.pluralLabel, fieldType: field?.type };

  switch (widget.type) {
    case 'count':
      return { ...base, value: rows.length };
    case 'sum':
    case 'avg': {
      const nums = rows.map((r) => Number(r.data[widget.field])).filter(Number.isFinite);
      const sum = nums.reduce((a, b) => a + b, 0);
      return { ...base, value: widget.type === 'sum' ? sum : nums.length ? sum / nums.length : 0 };
    }
    case 'by_stage': {
      const stageField = obj.fields.find((f) => f.type === 'stage');
      const valueField = obj.fields.find((f) => f.key === widget.field);
      const series = (obj.pipeline?.stages || []).map((s) => {
        const items = rows.filter((r) => r.data[stageField.key] === s.key);
        return {
          key: s.key,
          label: s.label,
          color: s.color,
          count: items.length,
          value: valueField ? items.reduce((a, r) => a + (Number(r.data[valueField.key]) || 0), 0) : undefined,
        };
      });
      return { ...base, series };
    }
    case 'group': {
      const counts = new Map();
      for (const r of rows) {
        const raw = r.data[widget.field];
        const keys = Array.isArray(raw) ? raw : [raw];
        for (const k of keys) {
          const label = displayValue(field, k, obj) || 'Not set';
          counts.set(label, (counts.get(label) || 0) + 1);
        }
      }
      const series = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([label, count]) => ({ label, count }));
      return { ...base, series };
    }
    default:
      return { ...base, error: 'Unknown widget' };
  }
}

export function computeDashboard(user) {
  const db = getDb();
  const cfg = getConfig();
  const widgets = cfg.dashboard.map((w) => {
    try { return computeWidget(w); } catch (e) { return { label: w.label, type: w.type, error: e.message }; }
  });
  const now = new Date().toISOString();
  const myTasks = db
    .prepare(`SELECT t.*, r.title AS record_title, r.object AS record_object FROM tasks t
              LEFT JOIN records r ON r.id = t.record_id
              WHERE t.assignee_id = ? AND t.done = 0 ORDER BY (t.due_at IS NULL), t.due_at LIMIT 8`)
    .all(user.id);
  const overdue = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE assignee_id = ? AND done = 0 AND due_at < ?').get(user.id, now).n;
  const recent = db
    .prepare(`SELECT a.*, r.title AS record_title, r.object AS record_object, u.name AS user_name FROM activities a
              LEFT JOIN records r ON r.id = a.record_id LEFT JOIN users u ON u.id = a.user_id
              ORDER BY a.id DESC LIMIT 12`)
    .all();
  const totals = cfg.objects.map((o) => ({
    object: o.key,
    label: o.pluralLabel,
    icon: o.icon,
    count: db.prepare('SELECT COUNT(*) AS n FROM records WHERE object = ?').get(o.key).n,
  }));
  return { widgets, myTasks, overdue, recent, totals };
}
