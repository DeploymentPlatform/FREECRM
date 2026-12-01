// Template / workspace configuration schema.
// One config describes a whole CRM: objects (Leads, Patients, Properties...),
// their fields, pipelines, workflows and dashboard widgets.
// The same shape is used for industry templates in /templates and for the
// live config that each business customizes in Settings.

export const FIELD_TYPES = [
  'text', 'textarea', 'number', 'currency', 'percent',
  'date', 'datetime', 'email', 'phone', 'url',
  'select', 'multiselect', 'checkbox', 'relation', 'user', 'stage',
];

export const COLORS = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink', 'teal', 'indigo'];

export const TRIGGER_TYPES = ['record.created', 'record.updated', 'stage.changed', 'date.reached'];

export const ACTION_TYPES = ['create_task', 'update_field', 'add_note', 'create_record', 'send_email', 'send_webhook'];

export const CONDITION_OPS = [
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte',
  'contains', 'not_contains', 'empty', 'not_empty', 'in', 'not_in', 'changed',
];

export const WIDGET_TYPES = ['count', 'sum', 'avg', 'by_stage', 'group'];

const KEY_RE = /^[a-z][a-z0-9_]{0,49}$/;
const STAGE_KEY_RE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const NUMERIC = new Set(['number', 'currency', 'percent']);
const DATES = new Set(['date', 'datetime']);

export function slugify(text, fallback = 'item') {
  const s = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
  if (!s) return fallback;
  return /^[a-z]/.test(s) ? s : `${fallback}_${s}`.slice(0, 50);
}

/** Fill in defaults so the rest of the app can rely on every property existing. */
export function normalizeConfig(input) {
  const cfg = structuredClone(input || {});
  cfg.objects = Array.isArray(cfg.objects) ? cfg.objects : [];
  cfg.workflows = Array.isArray(cfg.workflows) ? cfg.workflows : [];
  cfg.dashboard = Array.isArray(cfg.dashboard) ? cfg.dashboard : [];
  for (const obj of cfg.objects) {
    obj.fields = Array.isArray(obj.fields) ? obj.fields : [];
    obj.label = obj.label || obj.key;
    obj.pluralLabel = obj.pluralLabel || `${obj.label}s`;
    obj.icon = obj.icon || '📁';
    obj.primaryField = obj.primaryField || obj.fields[0]?.key;
    for (const f of obj.fields) {
      f.label = f.label || f.key;
      if ((f.type === 'select' || f.type === 'multiselect') && !Array.isArray(f.options)) f.options = [];
    }
    const stageField = obj.fields.find((f) => f.type === 'stage');
    if (stageField && obj.pipeline) {
      obj.pipeline.field = stageField.key;
      for (const s of obj.pipeline.stages || []) {
        s.label = s.label || s.key;
        s.color = COLORS.includes(s.color) ? s.color : 'gray';
        s.type = ['won', 'lost'].includes(s.type) ? s.type : 'open';
      }
    }
    if (!Array.isArray(obj.listColumns) || obj.listColumns.length === 0) {
      obj.listColumns = obj.fields.filter((f) => f.type !== 'textarea').slice(0, 5).map((f) => f.key);
    }
    if (!Array.isArray(obj.cardFields)) {
      obj.cardFields = obj.listColumns.filter((k) => k !== obj.primaryField && k !== stageField?.key).slice(0, 2);
    }
    obj.defaultView = obj.defaultView === 'kanban' && stageField ? 'kanban' : obj.defaultView === 'kanban' ? 'list' : (obj.defaultView || 'list');
  }
  for (const wf of cfg.workflows) {
    wf.enabled = wf.enabled !== false;
    wf.conditions = Array.isArray(wf.conditions) ? wf.conditions : [];
    wf.actions = Array.isArray(wf.actions) ? wf.actions : [];
  }
  return cfg;
}

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/** Structure checks that must pass before anything else can read the config safely. */
function checkShape(input) {
  if (!isPlain(input)) return ['Config must be a JSON object.'];
  const errors = [];
  const list = (v, what) => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) { errors.push(`${what} must be a list ([...]).`); return []; }
    return v;
  };
  const items = (v, what) => list(v, what).filter((x, i) => {
    if (isPlain(x)) return true;
    errors.push(`${what} #${i + 1} must be a JSON object ({...}).`);
    return false;
  });
  for (const o of items(input.objects, '"objects"')) {
    const where = `Object "${typeof o.key === 'string' ? o.key : '?'}"`;
    items(o.fields, `${where}: field`);
    if (o.pipeline !== undefined) {
      if (!isPlain(o.pipeline)) errors.push(`${where}: "pipeline" must be a JSON object.`);
      else items(o.pipeline.stages, `${where}: stage`);
    }
    for (const k of ['listColumns', 'cardFields']) {
      if (list(o[k], `${where}: "${k}"`).some((c) => typeof c !== 'string')) errors.push(`${where}: "${k}" must list field keys.`);
    }
  }
  for (const w of items(input.workflows, '"workflows"')) {
    const where = `Workflow "${typeof w.name === 'string' ? w.name : '?'}"`;
    if (w.trigger !== undefined && !isPlain(w.trigger)) errors.push(`${where}: "trigger" must be a JSON object.`);
    items(w.conditions, `${where}: condition`);
    items(w.actions, `${where}: action`);
  }
  for (const d of items(input.dashboard, '"dashboard"')) {
    if (d.label !== undefined && typeof d.label !== 'string') errors.push('Dashboard widget: "label" must be text.');
  }
  return errors;
}

/**
 * Check a config for mistakes. Returns a list of human friendly error strings.
 * An empty list means the config is valid.
 */
export function validateConfig(input) {
  const shapeErrors = checkShape(input);
  if (shapeErrors.length) return shapeErrors;
  const errors = [];
  const err = (msg) => errors.push(msg);
  const cfg = normalizeConfig(input);

  if (cfg.objects.length === 0) err('Add at least one object (for example "Leads").');

  const objectKeys = new Set();
  for (const [i, obj] of cfg.objects.entries()) {
    const where = `Object "${obj.key || `#${i + 1}`}"`;
    if (!KEY_RE.test(obj.key || '')) err(`${where}: key must be lowercase letters, numbers or _ and start with a letter.`);
    if (objectKeys.has(obj.key)) err(`${where}: key is used twice.`);
    objectKeys.add(obj.key);
    if (obj.fields.length === 0) err(`${where}: add at least one field.`);
    for (const k of ['label', 'pluralLabel', 'icon']) if (!isText(obj[k])) err(`${where}: "${k}" must be text.`);
    if (obj.primaryField !== undefined && typeof obj.primaryField !== 'string') err(`${where}: "primaryField" must be a field key.`);
  }

  const objMap = new Map(cfg.objects.map((o) => [o.key, o]));

  for (const obj of cfg.objects) {
    const where = `Object "${obj.key}"`;
    const fieldKeys = new Set();
    let stageCount = 0;
    for (const f of obj.fields) {
      const fw = `${where}, field "${f.key || f.label || '?'}"`;
      if (!KEY_RE.test(f.key || '')) err(`${fw}: key must be lowercase letters, numbers or _ and start with a letter.`);
      if (fieldKeys.has(f.key)) err(`${fw}: key is used twice.`);
      if (['id', 'created_at', 'updated_at', 'owner_id', 'created_by'].includes(f.key)) err(`${fw}: "${f.key}" is a reserved name.`);
      fieldKeys.add(f.key);
      if (!FIELD_TYPES.includes(f.type)) err(`${fw}: unknown type "${f.type}". Use one of: ${FIELD_TYPES.join(', ')}.`);
      if (!isText(f.label)) err(`${fw}: "label" must be text.`);
      if ((f.type === 'select' || f.type === 'multiselect')) {
        if (!f.options.length) err(`${fw}: add at least one option.`);
        if (f.options.some((o) => typeof o !== 'string' || !o.trim())) err(`${fw}: options must be non-empty text.`);
      }
      if (f.type === 'relation' && !objMap.has(f.object)) err(`${fw}: links to unknown object "${f.object}".`);
      if (f.type === 'stage') stageCount += 1;
    }
    if (stageCount > 1) err(`${where}: only one "stage" field is allowed.`);
    if (stageCount === 1) {
      const stages = obj.pipeline?.stages;
      if (!Array.isArray(stages) || stages.length < 2) err(`${where}: a stage field needs a pipeline with at least 2 stages.`);
      else {
        const seen = new Set();
        for (const s of stages) {
          if (!STAGE_KEY_RE.test(s.key || '')) err(`${where}: stage key "${s.key}" is not valid.`);
          if (!isText(s.label)) err(`${where}: stage "${s.key}" needs a text label.`);
          if (seen.has(s.key)) err(`${where}: stage "${s.key}" is used twice.`);
          seen.add(s.key);
        }
      }
    } else if (obj.pipeline) {
      err(`${where}: has a pipeline but no field of type "stage".`);
    }
    if (!fieldKeys.has(obj.primaryField)) err(`${where}: primaryField "${obj.primaryField}" is not one of its fields.`);
    for (const c of obj.listColumns) if (!fieldKeys.has(c)) err(`${where}: list column "${c}" is not one of its fields.`);
    for (const c of obj.cardFields) if (!fieldKeys.has(c)) err(`${where}: card field "${c}" is not one of its fields.`);
  }

  const fieldOf = (objectKey, fieldKey) => objMap.get(objectKey)?.fields.find((f) => f.key === fieldKey);
  const stageKeys = (objectKey) => new Set((objMap.get(objectKey)?.pipeline?.stages || []).map((s) => s.key));

  const checkConditions = (conditions, objectKey, where) => {
    for (const c of conditions || []) {
      if (!CONDITION_OPS.includes(c.op)) err(`${where}: unknown condition "${c.op}".`);
      if (!fieldOf(objectKey, c.field)) err(`${where}: condition field "${c.field}" does not exist on "${objectKey}".`);
    }
  };

  const wfIds = new Set();
  for (const [i, wf] of cfg.workflows.entries()) {
    const where = `Workflow "${wf.name || wf.id || `#${i + 1}`}"`;
    if (!wf.id || typeof wf.id !== 'string') err(`${where}: needs an id.`);
    if (wfIds.has(wf.id)) err(`${where}: id "${wf.id}" is used twice.`);
    wfIds.add(wf.id);
    if (!isText(wf.name)) err(`${where}: needs a name.`);
    const t = wf.trigger || {};
    if (!TRIGGER_TYPES.includes(t.type)) { err(`${where}: unknown trigger "${t.type}".`); continue; }
    if (!objMap.has(t.object)) { err(`${where}: trigger object "${t.object}" does not exist.`); continue; }
    if (t.type === 'record.updated' && t.field && !fieldOf(t.object, t.field)) err(`${where}: trigger field "${t.field}" does not exist.`);
    if (t.type === 'stage.changed') {
      const keys = stageKeys(t.object);
      if (keys.size === 0) err(`${where}: object "${t.object}" has no pipeline.`);
      if (t.to && !keys.has(t.to)) err(`${where}: stage "${t.to}" does not exist.`);
      if (t.from && !keys.has(t.from)) err(`${where}: stage "${t.from}" does not exist.`);
    }
    if (t.type === 'date.reached') {
      const f = fieldOf(t.object, t.field);
      if (!f || !DATES.has(f.type)) err(`${where}: date trigger needs a date field.`);
      if (t.offsetDays !== undefined && !Number.isInteger(t.offsetDays)) err(`${where}: offsetDays must be a whole number.`);
    }
    checkConditions(wf.conditions, t.object, where);
    if (wf.actions.length === 0) err(`${where}: add at least one action.`);
    for (const a of wf.actions) {
      if (!ACTION_TYPES.includes(a.type)) { err(`${where}: unknown action "${a.type}".`); continue; }
      if (a.type === 'create_task' && !a.title) err(`${where}: create_task needs a title.`);
      if (a.type === 'update_field' && !fieldOf(t.object, a.field)) err(`${where}: update_field uses unknown field "${a.field}".`);
      if (a.type === 'add_note' && !a.text) err(`${where}: add_note needs text.`);
      if (a.type === 'create_record') {
        if (!objMap.has(a.object)) err(`${where}: create_record uses unknown object "${a.object}".`);
        else {
          for (const k of Object.keys(a.values || {})) if (!fieldOf(a.object, k)) err(`${where}: create_record sets unknown field "${k}" on "${a.object}".`);
          if (a.linkField) {
            const lf = fieldOf(a.object, a.linkField);
            if (!lf || lf.type !== 'relation' || lf.object !== t.object) err(`${where}: linkField "${a.linkField}" must be a relation to "${t.object}".`);
          }
        }
      }
      if (a.type === 'send_email' && (!a.to || !a.subject)) err(`${where}: send_email needs "to" and "subject".`);
      if (a.type === 'send_webhook' && !/^https?:\/\//.test(a.url || '')) err(`${where}: send_webhook needs a http(s) url.`);
    }
  }

  for (const [i, w] of cfg.dashboard.entries()) {
    const where = `Dashboard widget "${w.label || `#${i + 1}`}"`;
    if (!WIDGET_TYPES.includes(w.type)) { err(`${where}: unknown type "${w.type}".`); continue; }
    if (!objMap.has(w.object)) { err(`${where}: object "${w.object}" does not exist.`); continue; }
    if (w.type === 'sum' || w.type === 'avg') {
      const f = fieldOf(w.object, w.field);
      if (!f || !NUMERIC.has(f.type)) err(`${where}: needs a number or currency field.`);
    }
    if (w.type === 'group') {
      const f = fieldOf(w.object, w.field);
      if (!f || !['select', 'multiselect', 'user', 'checkbox', 'text'].includes(f.type)) err(`${where}: group needs a select, user, checkbox or text field.`);
    }
    if (w.type === 'by_stage' && stageKeys(w.object).size === 0) err(`${where}: object "${w.object}" has no pipeline.`);
    checkConditions(w.filter, w.object, where);
  }

  // Sample data is optional; only check that it targets real objects.
  if (cfg.sampleData) {
    for (const key of Object.keys(cfg.sampleData)) {
      if (!objMap.has(key)) err(`sampleData: unknown object "${key}".`);
      else if (!Array.isArray(cfg.sampleData[key])) err(`sampleData.${key} must be a list.`);
    }
  }
  return errors;
}

export function isNumericType(type) { return NUMERIC.has(type); }
export function isDateType(type) { return DATES.has(type); }
