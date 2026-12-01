import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { post } from '../../lib/api.js';
import Modal, { Empty, ErrorBox } from '../../components/Modal.jsx';
import { useSaveConfig } from './useSaveConfig.js';

const TRIGGERS = [
  ['record.created', 'A new record is added'],
  ['record.updated', 'A record is changed'],
  ['stage.changed', 'A record moves to a stage'],
  ['date.reached', 'A date arrives (reminders)'],
];
const OPS = [
  ['eq', 'is'], ['neq', 'is not'], ['in', 'is any of'], ['not_in', 'is none of'],
  ['contains', 'contains'], ['not_contains', 'does not contain'],
  ['gt', 'is more than'], ['gte', 'is at least'], ['lt', 'is less than'], ['lte', 'is at most'],
  ['empty', 'is empty'], ['not_empty', 'is not empty'], ['changed', 'was just changed'],
];
const ACTIONS = [
  ['create_task', 'Create a task'],
  ['update_field', 'Change a field'],
  ['add_note', 'Add a note'],
  ['create_record', 'Create a record in another list'],
  ['send_email', 'Send an email'],
  ['send_webhook', 'Call a webhook (WhatsApp tools, Zapier, n8n…)'],
];
const DUE = [['15m', 'in 15 minutes'], ['1h', 'in 1 hour'], ['4h', 'in 4 hours'], ['1d', 'in 1 day'], ['2d', 'in 2 days'], ['3d', 'in 3 days'], ['1w', 'in 1 week']];

export function describeWorkflow(wf, config) {
  const obj = config.objects.find((o) => o.key === wf.trigger?.object);
  if (!obj) return 'Uses a list that no longer exists';
  const t = wf.trigger;
  const stage = (k) => obj.pipeline?.stages.find((s) => s.key === k)?.label || k;
  const field = (k) => obj.fields.find((f) => f.key === k)?.label || k;
  let when;
  if (t.type === 'record.created') when = `When a ${obj.label.toLowerCase()} is added`;
  else if (t.type === 'record.updated') when = `When ${t.field ? `"${field(t.field)}"${t.to ? ` becomes "${t.to}"` : ' changes'}` : `a ${obj.label.toLowerCase()} changes`}`;
  else if (t.type === 'stage.changed') when = `When a ${obj.label.toLowerCase()} moves to ${t.to ? `"${stage(t.to)}"` : 'any stage'}`;
  else {
    const off = t.offsetDays || 0;
    const rel = off === 0 ? 'on' : off < 0 ? `${-off} day${off === -1 ? '' : 's'} before` : `${off} day${off === 1 ? '' : 's'} after`;
    when = `${rel[0].toUpperCase()}${rel.slice(1)} "${field(t.field)}"${t.yearly ? ' (every year)' : ''}`;
  }
  const n = wf.actions.length;
  return `${when}${wf.conditions?.length ? `, if ${wf.conditions.length} condition${wf.conditions.length > 1 ? 's' : ''} match` : ''} → ${n} action${n === 1 ? '' : 's'}`;
}

export default function Workflows() {
  const { config, toast } = useApp();
  const { save, error } = useSaveConfig();
  const [editing, setEditing] = useState(null);

  const saveWorkflows = (workflows, msg) => save({ ...config, workflows }, msg);

  const toggle = (wf) => saveWorkflows(config.workflows.map((w) => (w.id === wf.id ? { ...w, enabled: !w.enabled } : w)), wf.enabled ? 'Automation turned off' : 'Automation turned on');
  const remove = (wf) => {
    if (!window.confirm(`Delete the automation "${wf.name}"?`)) return;
    saveWorkflows(config.workflows.filter((w) => w.id !== wf.id), 'Automation deleted');
  };
  const runNow = async () => {
    const r = await post('/workflows/run-scheduled');
    toast(r.ran ? `${r.ran} reminder automations ran` : 'No reminders due right now');
  };

  return (
    <div className="stack">
      <div className="row wrap">
        <div className="notice grow">Automations do the boring work: create follow-up tasks, set reminders before visits, send emails, update fields. Date reminders are checked every 15 minutes.</div>
      </div>
      <ErrorBox error={error} />
      <div className="card">
        <div className="card-head">
          <h2 className="grow">Automations</h2>
          <button className="btn sm" onClick={runNow}>Check reminders now</button>
          <button className="btn primary sm" onClick={() => setEditing({})}>+ New automation</button>
        </div>
        {config.workflows.length === 0 && <Empty icon="⚡" title="No automations yet">Create one to save time on follow-ups.</Empty>}
        {config.workflows.map((wf) => (
          <div className="wf-card" key={wf.id}>
            <label className="switch" title={wf.enabled ? 'On' : 'Off'}>
              <input type="checkbox" checked={wf.enabled} onChange={() => toggle(wf)} aria-label={`Turn ${wf.name} ${wf.enabled ? 'off' : 'on'}`} /><span />
            </label>
            <div className="grow" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{wf.name}</div>
              <div className="wf-line">{describeWorkflow(wf, config)}</div>
            </div>
            <button className="btn sm" onClick={() => setEditing(wf)}>Edit</button>
            <button className="btn sm ghost danger" onClick={() => remove(wf)} aria-label="Delete">✕</button>
          </div>
        ))}
      </div>
      {editing && (
        <WorkflowEditor
          initial={editing}
          serverError={error}
          onClose={() => setEditing(null)}
          onSave={async (wf) => {
            const exists = config.workflows.some((w) => w.id === wf.id);
            const list = exists ? config.workflows.map((w) => (w.id === wf.id ? wf : w)) : [...config.workflows, wf];
            const ok = await saveWorkflows(list, 'Automation saved');
            if (ok) setEditing(null);
            return ok;
          }}
        />
      )}
    </div>
  );
}

function WorkflowEditor({ initial, onClose, onSave, serverError }) {
  const { config, users } = useApp();
  const [wf, setWf] = useState(() => structuredClone(initial.id ? initial : {
    id: `wf-${Date.now().toString(36)}`,
    name: '',
    enabled: true,
    trigger: { type: 'record.created', object: config.objects[0].key },
    conditions: [],
    actions: [{ type: 'create_task', title: '', dueIn: '1d', assignTo: 'owner' }],
  }));
  const [error, setError] = useState(null);
  const obj = config.objects.find((o) => o.key === wf.trigger.object) || config.objects[0];
  const stageField = obj.fields.find((f) => f.type === 'stage');
  const dateFields = obj.fields.filter((f) => f.type === 'date' || f.type === 'datetime');
  const set = (fn) => setWf((w) => { const n = structuredClone(w); fn(n); return n; });

  const submit = async () => {
    setError(null);
    if (!wf.name.trim()) { setError(new Error('Please give the automation a name.')); return; }
    const out = structuredClone(wf);
    for (const c of out.conditions) {
      if (['in', 'not_in'].includes(c.op) && typeof c.value === 'string') c.value = c.value.split(',').map((x) => x.trim()).filter(Boolean);
      if (['empty', 'not_empty', 'changed'].includes(c.op)) delete c.value;
    }
    if (out.trigger.type === 'date.reached') out.trigger.offsetDays = Number(out.trigger.offsetDays) || 0;
    await onSave(out);
  };

  const placeholders = ['title', ...obj.fields.map((f) => f.key), 'owner.name', 'today', 'today+7'];

  return (
    <Modal wide title={initial.id ? 'Edit automation' : 'New automation'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={submit}>Save automation</button></>}>
      <div className="stack">
        <ErrorBox error={error || serverError} />
        <div>
          <label className="label" htmlFor="wf-name">Name</label>
          <input id="wf-name" className="input" placeholder="e.g. Remind patient one day before appointment" value={wf.name} onChange={(e) => set((w) => { w.name = e.target.value; })} />
        </div>

        <div className="builder-block">
          <h3>1. When…</h3>
          <div className="builder-row">
            <select className="select" value={wf.trigger.type} onChange={(e) => set((w) => { w.trigger = { type: e.target.value, object: w.trigger.object }; })} aria-label="Trigger">
              {TRIGGERS.map(([v, l]) => <option key={v} value={v} disabled={(v === 'stage.changed' && !stageField) || (v === 'date.reached' && !dateFields.length)}>{l}</option>)}
            </select>
            <select className="select" value={wf.trigger.object} onChange={(e) => set((w) => { w.trigger = { type: 'record.created', object: e.target.value }; w.conditions = []; })} aria-label="List">
              {config.objects.map((o) => <option key={o.key} value={o.key}>in {o.pluralLabel}</option>)}
            </select>
          </div>
          {wf.trigger.type === 'record.updated' && (
            <div className="builder-row">
              <select className="select" value={wf.trigger.field || ''} onChange={(e) => set((w) => { w.trigger.field = e.target.value || undefined; })} aria-label="Field">
                <option value="">Any field changes</option>
                {obj.fields.map((f) => <option key={f.key} value={f.key}>"{f.label}" changes</option>)}
              </select>
              {wf.trigger.field && <input className="input" placeholder="…to this value (optional)" value={wf.trigger.to || ''} onChange={(e) => set((w) => { w.trigger.to = e.target.value || undefined; })} />}
            </div>
          )}
          {wf.trigger.type === 'stage.changed' && stageField && (
            <div className="builder-row">
              <select className="select" value={wf.trigger.to || ''} onChange={(e) => set((w) => { w.trigger.to = e.target.value || undefined; })} aria-label="To stage">
                <option value="">Moves to any stage</option>
                {obj.pipeline.stages.map((s) => <option key={s.key} value={s.key}>Moves to "{s.label}"</option>)}
              </select>
            </div>
          )}
          {wf.trigger.type === 'date.reached' && (
            <div className="builder-row">
              <input className="input" type="number" value={Math.abs(wf.trigger.offsetDays || 0)} min={0} max={365}
                onChange={(e) => set((w) => { const n = Math.abs(Number(e.target.value) || 0); w.trigger.offsetDays = (w.trigger.offsetDays || 0) > 0 ? n : -n; })} aria-label="Days" />
              <select className="select" value={(wf.trigger.offsetDays || 0) > 0 ? 'after' : (wf.trigger.offsetDays || 0) < 0 ? 'before' : 'on'}
                onChange={(e) => set((w) => { const n = Math.abs(w.trigger.offsetDays || 0) || 1; w.trigger.offsetDays = e.target.value === 'on' ? 0 : e.target.value === 'after' ? n : -n; })} aria-label="Before or after">
                <option value="before">days before</option><option value="on">on the day of</option><option value="after">days after</option>
              </select>
              <select className="select" value={wf.trigger.field || ''} onChange={(e) => set((w) => { w.trigger.field = e.target.value; })} aria-label="Date field">
                <option value="" disabled>Pick a date field</option>
                {dateFields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
              <label className="check"><input type="checkbox" checked={!!wf.trigger.yearly} onChange={(e) => set((w) => { w.trigger.yearly = e.target.checked || undefined; })} /> Every year (birthdays, renewals)</label>
            </div>
          )}
        </div>

        <div className="builder-block">
          <h3>2. Only if… <span className="muted small" style={{ fontWeight: 400 }}>(optional, all must match)</span></h3>
          {wf.conditions.map((c, i) => {
            const f = obj.fields.find((x) => x.key === c.field) || obj.fields[0];
            const noValue = ['empty', 'not_empty', 'changed'].includes(c.op);
            const options = f.type === 'stage' ? obj.pipeline.stages.map((s) => [s.key, s.label]) : ['select', 'multiselect'].includes(f.type) ? f.options.map((o) => [o, o]) : null;
            return (
              <div className="builder-row" key={i}>
                <select className="select" value={c.field} onChange={(e) => set((w) => { w.conditions[i] = { field: e.target.value, op: 'eq', value: '' }; })} aria-label="Field">
                  {obj.fields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                </select>
                <select className="select" value={c.op} onChange={(e) => set((w) => { w.conditions[i].op = e.target.value; })} aria-label="Condition">
                  {OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                {!noValue && (options && !['in', 'not_in'].includes(c.op)
                  ? (
                    <select className="select" value={c.value ?? ''} onChange={(e) => set((w) => { w.conditions[i].value = e.target.value; })} aria-label="Value">
                      <option value="">—</option>
                      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  )
                  : (
                    <input className="input" value={Array.isArray(c.value) ? c.value.join(', ') : c.value ?? ''} placeholder={['in', 'not_in'].includes(c.op) ? (options ? options.map((o) => o[0]).join(', ') : 'a, b, c') : 'value'}
                      onChange={(e) => set((w) => { w.conditions[i].value = e.target.value; })} aria-label="Value" />
                  ))}
                <button className="btn ghost sm" onClick={() => set((w) => { w.conditions.splice(i, 1); })} aria-label="Remove condition">✕</button>
              </div>
            );
          })}
          <div style={{ marginTop: 8 }}>
            <button className="btn sm" onClick={() => set((w) => { w.conditions.push({ field: obj.fields[0].key, op: 'eq', value: '' }); })}>+ Add condition</button>
          </div>
        </div>

        <div className="builder-block">
          <h3>3. Then do this</h3>
          {wf.actions.map((a, i) => (
            <div key={i} style={{ borderTop: i ? '1px solid var(--border)' : 'none', paddingTop: i ? 10 : 0, marginTop: i ? 10 : 0 }}>
              <div className="builder-row">
                <select className="select" value={a.type} onChange={(e) => set((w) => { w.actions[i] = defaultAction(e.target.value, obj, config); })} aria-label="Action">
                  {ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <button className="btn ghost sm" onClick={() => set((w) => { w.actions.splice(i, 1); })} disabled={wf.actions.length === 1} aria-label="Remove action">✕</button>
              </div>
              <ActionInputs action={a} obj={obj} config={config} users={users} onChange={(fn) => set((w) => fn(w.actions[i]))} />
            </div>
          ))}
          <div style={{ marginTop: 10 }}>
            <button className="btn sm" onClick={() => set((w) => { w.actions.push(defaultAction('create_task', obj, config)); })}>+ Add another action</button>
          </div>
          <div className="help" style={{ marginTop: 10 }}>
            Use placeholders in text: {placeholders.map((p) => <code key={p} className="mono" style={{ marginRight: 6 }}>{`{{${p}}}`}</code>)}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function defaultAction(type, obj, config) {
  switch (type) {
    case 'create_task': return { type, title: `Follow up with {{${obj.primaryField}}}`, dueIn: '1d', assignTo: 'owner' };
    case 'update_field': return { type, field: obj.fields[0].key, value: '' };
    case 'add_note': return { type, text: '' };
    case 'create_record': return { type, object: config.objects.find((o) => o.key !== obj.key)?.key || obj.key, values: {} };
    case 'send_email': return { type, to: obj.fields.find((f) => f.type === 'email') ? `{{${obj.fields.find((f) => f.type === 'email').key}}}` : '', subject: '', body: '' };
    case 'send_webhook': return { type, url: 'https://' };
    default: return { type };
  }
}

function ActionInputs({ action: a, obj, config, users, onChange }) {
  const input = (key, placeholder, props = {}) => (
    <input className="input" placeholder={placeholder} value={a[key] ?? ''} onChange={(e) => onChange((x) => { x[key] = e.target.value; })} aria-label={placeholder} {...props} />
  );
  switch (a.type) {
    case 'create_task':
      return (
        <>
          <div className="builder-row">{input('title', 'Task title, e.g. Call {{name}}')}</div>
          <div className="builder-row">
            <select className="select" value={a.dueAt ? '__field' : a.dueIn || ''} aria-label="Due"
              onChange={(e) => onChange((x) => {
                if (e.target.value === '__field') { delete x.dueIn; x.dueAt = `{{${obj.fields.find((f) => f.type === 'date' || f.type === 'datetime')?.key || ''}}}`; } else { delete x.dueAt; x.dueIn = e.target.value || undefined; }
              })}>
              <option value="">No due date</option>
              {DUE.map(([v, l]) => <option key={v} value={v}>Due {l}</option>)}
              {a.dueIn && !DUE.some(([v]) => v === a.dueIn) && <option value={a.dueIn}>Due in {a.dueIn}</option>}
              {obj.fields.some((f) => f.type === 'date' || f.type === 'datetime') && <option value="__field">Due on a date field</option>}
            </select>
            {a.dueAt !== undefined && (
              <select className="select" value={a.dueAt.replace(/[{}]/g, '')} onChange={(e) => onChange((x) => { x.dueAt = `{{${e.target.value}}}`; })} aria-label="Date field">
                {obj.fields.filter((f) => f.type === 'date' || f.type === 'datetime').map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            )}
            <select className="select" value={a.assignTo || 'owner'} onChange={(e) => onChange((x) => { x.assignTo = e.target.value; })} aria-label="Assign to">
              <option value="owner">Assign to record owner</option>
              <option value="actor">Assign to the person who made the change</option>
              {users.filter((u) => u.active).map((u) => <option key={u.id} value={u.email}>Assign to {u.name}</option>)}
            </select>
          </div>
          <div className="builder-row">{input('description', 'Details (optional)')}</div>
        </>
      );
    case 'update_field':
      return (
        <div className="builder-row">
          <select className="select" value={a.field} onChange={(e) => onChange((x) => { x.field = e.target.value; x.value = ''; })} aria-label="Field">
            {obj.fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
          {(() => {
            const f = obj.fields.find((x) => x.key === a.field);
            const opts = f?.type === 'stage' ? obj.pipeline.stages.map((s) => [s.key, s.label]) : ['select'].includes(f?.type) ? f.options.map((o) => [o, o]) : null;
            if (opts) {
              return (
                <select className="select" value={a.value ?? ''} onChange={(e) => onChange((x) => { x.value = e.target.value; })} aria-label="New value">
                  <option value="">—</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              );
            }
            if (f?.type === 'checkbox') {
              return (
                <select className="select" value={String(a.value)} onChange={(e) => onChange((x) => { x.value = e.target.value === 'true'; })} aria-label="New value">
                  <option value="true">Yes</option><option value="false">No</option>
                </select>
              );
            }
            return input('value', f?.type === 'date' ? 'e.g. {{today+7}}' : 'New value');
          })()}
        </div>
      );
    case 'add_note':
      return <div className="builder-row"><textarea className="textarea" placeholder="Note text" value={a.text || ''} onChange={(e) => onChange((x) => { x.text = e.target.value; })} /></div>;
    case 'create_record': {
      const target = config.objects.find((o) => o.key === a.object) || config.objects[0];
      const linkFields = target.fields.filter((f) => f.type === 'relation' && f.object === obj.key);
      return (
        <>
          <div className="builder-row">
            <select className="select" value={a.object} onChange={(e) => onChange((x) => { x.object = e.target.value; x.values = {}; delete x.linkField; })} aria-label="List">
              {config.objects.map((o) => <option key={o.key} value={o.key}>New record in {o.pluralLabel}</option>)}
            </select>
            {linkFields.length > 0 && (
              <select className="select" value={a.linkField || ''} onChange={(e) => onChange((x) => { x.linkField = e.target.value || undefined; })} aria-label="Link back">
                <option value="">Don't link back</option>
                {linkFields.map((f) => <option key={f.key} value={f.key}>Link it back via "{f.label}"</option>)}
              </select>
            )}
          </div>
          {Object.entries(a.values || {}).map(([k, v]) => (
            <div className="builder-row" key={k}>
              <select className="select" value={k} onChange={(e) => onChange((x) => { const val = x.values[k]; delete x.values[k]; x.values[e.target.value] = val; })} aria-label="Field">
                {target.fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
              <input className="input" value={v} placeholder="Value, e.g. {{name}}" onChange={(e) => onChange((x) => { x.values[k] = e.target.value; })} aria-label="Value" />
              <button className="btn ghost sm" onClick={() => onChange((x) => { delete x.values[k]; })} aria-label="Remove">✕</button>
            </div>
          ))}
          <div className="builder-row">
            <button className="btn sm" onClick={() => onChange((x) => { const free = target.fields.find((f) => !(f.key in (x.values || {})) && f.key !== x.linkField); if (free) x.values = { ...(x.values || {}), [free.key]: '' }; })}>+ Set a field</button>
          </div>
        </>
      );
    }
    case 'send_email':
      return (
        <>
          <div className="builder-row">{input('to', 'To, e.g. {{email}} or name@example.com')}{input('subject', 'Subject')}</div>
          <div className="builder-row"><textarea className="textarea" placeholder="Message" value={a.body || ''} onChange={(e) => onChange((x) => { x.body = e.target.value; })} /></div>
          <div className="help">Emails are sent only when SMTP is set up (see README). Otherwise they wait in the Automation log.</div>
        </>
      );
    case 'send_webhook':
      return <div className="builder-row">{input('url', 'https://your-tool.com/webhook', { type: 'url' })}</div>;
    default:
      return null;
  }
}
