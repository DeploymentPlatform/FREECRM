import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { slugify } from '../../lib/format.js';
import { ErrorBox } from '../../components/Modal.jsx';
import { useSaveConfig } from './useSaveConfig.js';

export const FIELD_TYPES = [
  ['text', 'Short text'], ['textarea', 'Long text'], ['phone', 'Phone'], ['email', 'Email'],
  ['number', 'Number'], ['currency', 'Money'], ['percent', 'Percent'],
  ['date', 'Date'], ['datetime', 'Date & time'],
  ['select', 'Dropdown (one)'], ['multiselect', 'Tags (many)'], ['checkbox', 'Yes / No'],
  ['relation', 'Link to another list'], ['user', 'Team member'], ['url', 'Website link'],
];
const COLORS = ['gray', 'blue', 'teal', 'green', 'yellow', 'orange', 'red', 'pink', 'purple', 'indigo'];

const uniqueKey = (base, taken) => {
  let k = base;
  let i = 2;
  while (taken.includes(k)) { k = `${base}_${i}`; i += 1; }
  return k;
};

export default function Customize() {
  const { config } = useApp();
  const [draft, setDraft] = useState(() => structuredClone(config));
  const [selected, setSelected] = useState(config.objects[0]?.key);
  const [dirty, setDirty] = useState(false);
  const { save, error, saving } = useSaveConfig();

  const obj = draft.objects.find((o) => o.key === selected) || draft.objects[0];

  const update = (fn) => {
    setDraft((d) => {
      const next = structuredClone(d);
      fn(next);
      return next;
    });
    setDirty(true);
  };
  const updateObj = (fn) => update((d) => fn(d.objects.find((o) => o.key === obj.key)));

  const addObject = () => {
    const label = window.prompt('Name of the new list (singular), e.g. "Vendor", "Invoice", "Vehicle"');
    if (!label?.trim()) return;
    const key = uniqueKey(`${slugify(label, 'list')}s`.replace(/ss$/, 's'), draft.objects.map((o) => o.key));
    update((d) => {
      d.objects.push({
        key, label: label.trim(), pluralLabel: `${label.trim()}s`, icon: '📁', primaryField: 'name', _new: true,
        fields: [{ key: 'name', label: 'Name', type: 'text', required: true }], listColumns: ['name'], cardFields: [], defaultView: 'list',
      });
    });
    setSelected(key);
  };

  const deleteObject = () => {
    if (draft.objects.length === 1) return window.alert('You need at least one list.');
    if (!window.confirm(`Remove "${obj.pluralLabel}"? Its records stay in the database but will be hidden. Automations and dashboard widgets that use it must also be removed.`)) return;
    update((d) => {
      d.objects = d.objects.filter((o) => o.key !== obj.key);
      d.workflows = d.workflows.filter((w) => w.trigger?.object !== obj.key);
      d.dashboard = d.dashboard.filter((w) => w.object !== obj.key);
    });
    setSelected(draft.objects.find((o) => o.key !== obj.key)?.key);
  };

  const onSave = async () => {
    const out = structuredClone(draft);
    for (const o of out.objects) {
      // keep list/card columns in field order
      o.listColumns = o.fields.filter((f) => o.listColumns.includes(f.key)).map((f) => f.key);
      o.cardFields = o.fields.filter((f) => (o.cardFields || []).includes(f.key)).map((f) => f.key);
      if (!o.listColumns.length) o.listColumns = [o.primaryField];
    }
    const saved = await save(out, 'Changes saved');
    if (saved) { setDraft(structuredClone(saved)); setDirty(false); }
  };

  return (
    <div className="stack">
      <div className="notice">
        Change what you track. Rename fields, add new ones, change stages. Your existing records are kept.
        Changes apply after you click <b>Save changes</b>.
      </div>
      <ErrorBox error={error} />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(170px, 210px) minmax(0, 1fr)', alignItems: 'start' }}>
        <div className="card">
          <div className="card-head"><h3 className="grow">Lists</h3></div>
          <div className="card-body editor-list" style={{ padding: 8 }}>
            {draft.objects.map((o) => (
              <button key={o.key} className={o.key === obj?.key ? 'active' : ''} onClick={() => setSelected(o.key)}>
                <span>{o.icon}</span>{o.pluralLabel}
              </button>
            ))}
            <button onClick={addObject} style={{ color: 'var(--accent)' }}>+ Add a list</button>
          </div>
        </div>
        {obj && <ObjectEditor key={obj.key} obj={obj} draft={draft} updateObj={updateObj} onDelete={deleteObject} />}
      </div>
      <div className="row" style={{ position: 'sticky', bottom: 0, background: 'var(--bg)', padding: '12px 0', borderTop: '1px solid var(--border)' }}>
        {dirty ? <span className="small tone-warn">You have unsaved changes</span> : <span className="small muted">All changes saved</span>}
        <span className="spacer" />
        <button className="btn" disabled={!dirty} onClick={() => { setDraft(structuredClone(config)); setDirty(false); }}>Discard</button>
        <button className="btn primary" disabled={!dirty || saving} onClick={onSave}>{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </div>
  );
}

function ObjectEditor({ obj, draft, updateObj, onDelete }) {
  const stageField = obj.fields.find((f) => f.type === 'stage');
  const titleCandidates = obj.fields.filter((f) => ['text', 'relation', 'email', 'phone', 'select', 'number'].includes(f.type));

  const setField = (i, patchFn) => updateObj((o) => patchFn(o.fields[i], o));
  const move = (i, dir) => updateObj((o) => {
    const j = i + dir;
    if (j < 0 || j >= o.fields.length) return;
    [o.fields[i], o.fields[j]] = [o.fields[j], o.fields[i]];
  });
  const removeField = (i) => {
    const f = obj.fields[i];
    if (f.key === obj.primaryField) return window.alert('This field is used as the title. Pick another title field first.');
    if (!window.confirm(`Remove the field "${f.label}"? Existing values are kept in the database but hidden.`)) return;
    updateObj((o) => {
      o.fields.splice(i, 1);
      o.listColumns = o.listColumns.filter((k) => k !== f.key);
      o.cardFields = (o.cardFields || []).filter((k) => k !== f.key);
      if (f.type === 'stage') { delete o.pipeline; o.defaultView = 'list'; }
    });
  };
  const addField = () => updateObj((o) => {
    const key = uniqueKey('new_field', o.fields.map((f) => f.key));
    o.fields.push({ key, label: 'New field', type: 'text', _new: true });
    o.listColumns.push(key);
  });
  const addPipeline = () => updateObj((o) => {
    const key = uniqueKey('stage', o.fields.map((f) => f.key));
    o.fields.push({ key, label: 'Stage', type: 'stage' });
    o.pipeline = {
      field: key,
      stages: [
        { key: 'new', label: 'New', color: 'blue', type: 'open' },
        { key: 'in_progress', label: 'In progress', color: 'yellow', type: 'open' },
        { key: 'won', label: 'Won', color: 'green', type: 'won' },
        { key: 'lost', label: 'Lost', color: 'red', type: 'lost' },
      ],
    };
    o.listColumns.push(key);
    o.defaultView = 'kanban';
  });

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head"><h3 className="grow">{obj.icon} {obj.pluralLabel}</h3><button className="btn sm danger" onClick={onDelete}>Remove list</button></div>
        <div className="card-body">
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
            <div><label className="label">Name (one)</label><input className="input" value={obj.label} onChange={(e) => updateObj((o) => { o.label = e.target.value; })} /></div>
            <div><label className="label">Name (many)</label><input className="input" value={obj.pluralLabel} onChange={(e) => updateObj((o) => { o.pluralLabel = e.target.value; })} /></div>
            <div><label className="label">Icon (emoji)</label><input className="input" value={obj.icon} maxLength={4} onChange={(e) => updateObj((o) => { o.icon = e.target.value; })} /></div>
            <div>
              <label className="label">Title field</label>
              <select className="select" value={obj.primaryField} onChange={(e) => updateObj((o) => { o.primaryField = e.target.value; })}>
                {titleCandidates.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </div>
            {stageField && (
              <div>
                <label className="label">Default view</label>
                <select className="select" value={obj.defaultView} onChange={(e) => updateObj((o) => { o.defaultView = e.target.value; })}>
                  <option value="kanban">Board</option><option value="list">List</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h3 className="grow">Fields</h3><span className="small muted">{obj.fields.length}</span></div>
        <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
          <div className="field-row small muted" style={{ fontWeight: 600 }}>
            <span>Label</span><span>Type</span><span /><span />
          </div>
          {obj.fields.map((f, i) => (
            <div key={i} className="field-row">
              <input className="input sm" value={f.label} aria-label="Field label"
                onChange={(e) => {
                  const label = e.target.value;
                  updateObj((o) => {
                    const fld = o.fields[i];
                    fld.label = label;
                    if (!fld._new) return;
                    // New fields get their internal key from the label. Existing keys never change, so data is kept.
                    const old = fld.key;
                    const k = uniqueKey(slugify(label), o.fields.filter((_, j) => j !== i).map((x) => x.key));
                    fld.key = k;
                    o.listColumns = o.listColumns.map((c) => (c === old ? k : c));
                    o.cardFields = (o.cardFields || []).map((c) => (c === old ? k : c));
                    if (o.primaryField === old) o.primaryField = k;
                  });
                }} />
              {f.type === 'stage'
                ? <span className="small muted">Stage (pipeline)</span>
                : (
                  <select className="select sm" value={f.type} aria-label="Field type" onChange={(e) => setField(i, (fld) => {
                    fld.type = e.target.value;
                    if (['select', 'multiselect'].includes(fld.type) && !fld.options?.length) fld.options = ['Option 1', 'Option 2'];
                    if (fld.type === 'relation' && !fld.object) fld.object = draft.objects.find((o) => o.key !== obj.key)?.key || obj.key;
                  })}>
                    {FIELD_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                )}
              <span className="row" style={{ gap: 2 }}>
                <button className="btn ghost sm icon" onClick={() => move(i, -1)} aria-label="Move up" disabled={i === 0}>↑</button>
                <button className="btn ghost sm icon" onClick={() => move(i, 1)} aria-label="Move down" disabled={i === obj.fields.length - 1}>↓</button>
              </span>
              <button className="btn ghost sm icon danger" onClick={() => removeField(i)} aria-label="Remove field">✕</button>
              <div className="field-extra row wrap" style={{ gap: 14 }}>
                <label className="check small" title="Must be filled"><input type="checkbox" checked={!!f.required} onChange={(e) => setField(i, (fld) => { fld.required = e.target.checked; })} />Required</label>
                <label className="check small" title="Show as a column in the list"><input type="checkbox" checked={obj.listColumns.includes(f.key)}
                  onChange={(e) => updateObj((o) => { o.listColumns = e.target.checked ? [...o.listColumns, f.key] : o.listColumns.filter((k) => k !== f.key); })} />Show in list</label>
                {stageField && f.type !== 'stage' && (
                  <label className="check small" title="Show on board cards"><input type="checkbox" checked={(obj.cardFields || []).includes(f.key)}
                    onChange={(e) => updateObj((o) => { const cf = o.cardFields || []; o.cardFields = e.target.checked ? [...cf, f.key] : cf.filter((k) => k !== f.key); })} />Show on board card</label>
                )}
                {f.type === 'relation' && (
                  <span className="row" style={{ gap: 6 }}>
                    <span className="small muted">Links to</span>
                    <select className="select sm" style={{ width: 'auto' }} value={f.object} onChange={(e) => setField(i, (fld) => { fld.object = e.target.value; })} aria-label="Links to">
                      {draft.objects.map((o) => <option key={o.key} value={o.key}>{o.pluralLabel}</option>)}
                    </select>
                  </span>
                )}
              </div>
              {['select', 'multiselect'].includes(f.type) && (
                <div className="field-extra">
                  <label className="label small">Options (one per line)</label>
                  <textarea className="textarea" style={{ minHeight: 70 }} value={(f.options || []).join('\n')}
                    onChange={(e) => setField(i, (fld) => { fld.options = e.target.value.split('\n'); })}
                    onBlur={() => setField(i, (fld) => { fld.options = [...new Set(fld.options.map((x) => x.trim()).filter(Boolean))]; })} />
                </div>
              )}
            </div>
          ))}
          <div className="row" style={{ padding: '10px 0' }}>
            <button className="btn sm" onClick={addField}>+ Add field</button>
            {!stageField && <button className="btn sm" onClick={addPipeline}>+ Add stages (board view)</button>}
          </div>
        </div>
      </div>

      {stageField && obj.pipeline && <PipelineEditor obj={obj} updateObj={updateObj} />}
    </div>
  );
}

function PipelineEditor({ obj, updateObj }) {
  const stages = obj.pipeline.stages;
  const set = (i, fn) => updateObj((o) => fn(o.pipeline.stages[i]));
  const move = (i, dir) => updateObj((o) => {
    const s = o.pipeline.stages;
    const j = i + dir;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
  });
  const remove = (i) => {
    if (stages.length <= 2) return window.alert('A pipeline needs at least 2 stages.');
    if (!window.confirm(`Remove the stage "${stages[i].label}"? Records in this stage keep the old value until you move them.`)) return;
    updateObj((o) => { o.pipeline.stages.splice(i, 1); });
  };
  const add = () => updateObj((o) => {
    const key = uniqueKey('stage', o.pipeline.stages.map((s) => s.key));
    let at = o.pipeline.stages.findIndex((s) => s.type === 'won' || s.type === 'lost');
    if (at === -1) at = o.pipeline.stages.length;
    o.pipeline.stages.splice(at, 0, { key, label: 'New stage', color: 'gray', type: 'open', _new: true });
  });
  return (
    <div className="card">
      <div className="card-head"><h3 className="grow">Stages</h3><span className="small muted">Order = left to right on the board</span></div>
      <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
        {stages.map((s, i) => (
          <div key={i} className="field-row" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) auto auto' }}>
            <input className="input sm" value={s.label} aria-label="Stage name" onChange={(e) => set(i, (st) => {
              st.label = e.target.value;
              if (st._new) st.key = uniqueKey(slugify(e.target.value, 'stage'), stages.filter((x, j) => j !== i).map((x) => x.key));
            })} />
            <select className={`select sm c-${s.color}`} value={s.color} aria-label="Color" onChange={(e) => set(i, (st) => { st.color = e.target.value; })}>
              {COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="select sm" value={s.type || 'open'} aria-label="Stage type" onChange={(e) => set(i, (st) => { st.type = e.target.value; })}>
              <option value="open">In progress</option><option value="won">Won / done</option><option value="lost">Lost / closed</option>
            </select>
            <span className="row" style={{ gap: 2 }}>
              <button className="btn ghost sm icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move left">↑</button>
              <button className="btn ghost sm icon" onClick={() => move(i, 1)} disabled={i === stages.length - 1} aria-label="Move right">↓</button>
            </span>
            <button className="btn ghost sm icon danger" onClick={() => remove(i)} aria-label="Remove stage">✕</button>
          </div>
        ))}
        <div style={{ padding: '10px 0' }}><button className="btn sm" onClick={add}>+ Add stage</button></div>
      </div>
    </div>
  );
}
