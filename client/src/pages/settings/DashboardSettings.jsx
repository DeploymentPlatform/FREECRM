import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { ErrorBox } from '../../components/Modal.jsx';
import { useSaveConfig } from './useSaveConfig.js';

const TYPES = [
  ['count', 'Count of records'],
  ['sum', 'Total of a money/number field'],
  ['avg', 'Average of a money/number field'],
  ['by_stage', 'Chart: records by stage'],
  ['group', 'Chart: records grouped by a field'],
];

export default function DashboardSettings() {
  const { config } = useApp();
  const [widgets, setWidgets] = useState(() => structuredClone(config.dashboard));
  const [dirty, setDirty] = useState(false);
  const { save, error, saving } = useSaveConfig();

  const set = (fn) => { setWidgets((w) => { const n = structuredClone(w); fn(n); return n; }); setDirty(true); };
  const objOf = (key) => config.objects.find((o) => o.key === key) || config.objects[0];

  const fieldsFor = (w) => {
    const obj = objOf(w.object);
    if (w.type === 'sum' || w.type === 'avg') return obj.fields.filter((f) => ['number', 'currency', 'percent'].includes(f.type));
    if (w.type === 'group') return obj.fields.filter((f) => ['select', 'multiselect', 'user', 'checkbox', 'text'].includes(f.type));
    if (w.type === 'by_stage') return obj.fields.filter((f) => ['number', 'currency'].includes(f.type));
    return [];
  };

  const onSave = async () => {
    const ok = await save({ ...config, dashboard: widgets }, 'Dashboard saved');
    if (ok) setDirty(false);
  };

  return (
    <div className="stack">
      <div className="notice">Choose what shows on the Home page. Filters (for example "only open leads") can be edited in <b>Advanced (JSON)</b>.</div>
      <ErrorBox error={error} />
      <div className="card">
        <div className="card-head"><h2 className="grow">Home widgets</h2></div>
        <div className="card-body stack">
          {widgets.map((w, i) => {
            const fields = fieldsFor(w);
            return (
              <div key={i} className="builder-row" style={{ marginTop: 0, alignItems: 'center' }}>
                <input className="input" value={w.label} onChange={(e) => set((x) => { x[i].label = e.target.value; })} aria-label="Label" />
                <select className="select" value={w.type} onChange={(e) => set((x) => { x[i].type = e.target.value; delete x[i].field; })} aria-label="Type">
                  {TYPES.map(([v, l]) => <option key={v} value={v} disabled={v === 'by_stage' && !objOf(w.object).pipeline}>{l}</option>)}
                </select>
                <select className="select" value={w.object} onChange={(e) => set((x) => { x[i].object = e.target.value; delete x[i].field; delete x[i].filter; })} aria-label="List">
                  {config.objects.map((o) => <option key={o.key} value={o.key}>{o.pluralLabel}</option>)}
                </select>
                {w.type !== 'count' && (
                  <select className="select" value={w.field || ''} onChange={(e) => set((x) => { x[i].field = e.target.value || undefined; })} aria-label="Field">
                    {w.type === 'by_stage' && <option value="">(just count)</option>}
                    {w.type !== 'by_stage' && <option value="" disabled>Pick a field</option>}
                    {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                  </select>
                )}
                {w.filter?.length > 0 && <span className="pill" title="Has a filter">filtered</span>}
                <span className="row" style={{ gap: 2, flex: '0 0 auto' }}>
                  <button className="btn ghost sm icon" disabled={i === 0} onClick={() => set((x) => { [x[i - 1], x[i]] = [x[i], x[i - 1]]; })} aria-label="Move up">↑</button>
                  <button className="btn ghost sm icon danger" onClick={() => set((x) => { x.splice(i, 1); })} aria-label="Remove">✕</button>
                </span>
              </div>
            );
          })}
          <div><button className="btn sm" onClick={() => set((x) => { x.push({ type: 'count', label: `All ${config.objects[0].pluralLabel.toLowerCase()}`, object: config.objects[0].key }); })}>+ Add widget</button></div>
        </div>
      </div>
      <div className="row"><span className="spacer" /><button className="btn primary" disabled={!dirty || saving} onClick={onSave}>{saving ? 'Saving…' : 'Save dashboard'}</button></div>
    </div>
  );
}
