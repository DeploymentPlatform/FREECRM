import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { get, patch, post } from '../lib/api.js';
import { navigate, Link } from '../lib/router.jsx';
import { money, initials } from '../lib/format.js';
import { FieldValue } from '../components/Fields.jsx';
import RecordForm from '../components/RecordForm.jsx';
import Modal, { Empty, ErrorBox, Loading } from '../components/Modal.jsx';

const viewKey = (k) => `sahaya:view:${k}`;
function readView(obj) {
  try { return localStorage.getItem(viewKey(obj.key)) || obj.defaultView; } catch { return obj.defaultView; }
}

export default function ObjectPage({ objectKey }) {
  const { objectByKey } = useApp();
  const obj = objectByKey(objectKey);
  if (!obj) return <Empty icon="🤔" title="This list does not exist">It may have been removed in Customize.</Empty>;
  return <ObjectView obj={obj} />;
}

function ObjectView({ obj }) {
  const { workspace, toast } = useApp();
  const hasPipeline = !!obj.pipeline?.stages?.length;
  const [view, setView] = useState(() => (hasPipeline ? readView(obj) : 'list'));
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [owner, setOwner] = useState('');
  const [sort, setSort] = useState({ key: 'updated_at', dir: 'desc' });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ limit: view === 'kanban' ? '1000' : '500', sort: sort.key, dir: sort.dir });
    if (q.trim()) params.set('q', q.trim());
    if (stage && view === 'list') params.set('stage', stage);
    if (owner) params.set('owner', owner);
    try { setData(await get(`/records/${obj.key}?${params}`)); setError(null); } catch (e) { setError(e); }
  }, [obj.key, q, stage, owner, sort, view]);

  useEffect(() => {
    const t = setTimeout(load, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const changeView = (v) => {
    setView(v);
    try { localStorage.setItem(viewKey(obj.key), v); } catch { /* private mode */ }
  };

  const exportUrl = () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (stage) params.set('stage', stage);
    if (owner) params.set('owner', owner);
    return `/api/records/${obj.key}/export?${params}`;
  };

  const moveStage = async (record, stageKey) => {
    const stageField = obj.fields.find((f) => f.type === 'stage');
    setData((d) => ({ ...d, items: d.items.map((r) => (r.id === record.id ? { ...r, stage: stageKey, data: { ...r.data, [stageField.key]: stageKey } } : r)) }));
    try {
      await patch(`/records/${obj.key}/${record.id}`, { [stageField.key]: stageKey });
      toast(`Moved to ${obj.pipeline.stages.find((s) => s.key === stageKey)?.label}`);
      load();
    } catch (e) {
      toast(e.message, 'error');
      load();
    }
  };

  return (
    <div>
      <div className="page-head">
        <span style={{ fontSize: 26 }}>{obj.icon}</span>
        <div>
          <h1>{obj.pluralLabel}</h1>
          <div className="sub">{data ? `${data.total} ${data.total === 1 ? obj.label.toLowerCase() : obj.pluralLabel.toLowerCase()}` : ' '}</div>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => setImporting(true)}>Import</button>
        <a className="btn" href={exportUrl()}>Export</a>
        <button className="btn primary" onClick={() => setCreating({})}>+ New {obj.label.toLowerCase()}</button>
      </div>

      <div className="toolbar">
        <input className="input search-input" placeholder={`Search ${obj.pluralLabel.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {hasPipeline && view === 'list' && (
          <select className="select" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage">
            <option value="">All stages</option>
            {obj.pipeline.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        )}
        <select className="select" value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Owner">
          <option value="">Everyone's</option>
          <option value="me">Mine</option>
        </select>
        <span className="spacer" />
        {hasPipeline && (
          <div className="btn-group" role="group" aria-label="View">
            <button className={`btn sm ${view === 'kanban' ? 'active' : ''}`} onClick={() => changeView('kanban')}>Board</button>
            <button className={`btn sm ${view === 'list' ? 'active' : ''}`} onClick={() => changeView('list')}>List</button>
          </div>
        )}
      </div>

      <ErrorBox error={error} />
      {!data && !error && <Loading />}
      {data && view === 'list' && (
        <ListView obj={obj} data={data} sort={sort} setSort={setSort} onNew={() => setCreating({})} />
      )}
      {data && view === 'kanban' && (
        <KanbanView obj={obj} data={data} currency={workspace.currency} onMove={moveStage} onNew={(stageKey) => setCreating({ [obj.pipeline.field]: stageKey })} />
      )}

      {creating && (
        <RecordForm obj={obj} preset={creating} onClose={() => setCreating(null)} onSaved={(rec) => { setCreating(null); navigate(`/r/${obj.key}/${rec.id}`); }} />
      )}
      {importing && <ImportModal obj={obj} onClose={() => setImporting(false)} onDone={() => { setImporting(false); load(); }} />}
    </div>
  );
}

function ListView({ obj, data, sort, setSort, onNew }) {
  const { userById } = useApp();
  const cols = obj.listColumns.map((k) => obj.fields.find((f) => f.key === k)).filter(Boolean);
  if (data.items.length === 0) {
    return (
      <div className="card">
        <Empty icon={obj.icon} title={`No ${obj.pluralLabel.toLowerCase()} yet`}>
          <div style={{ marginTop: 10 }}><button className="btn primary" onClick={onNew}>+ Add the first one</button></div>
        </Empty>
      </div>
    );
  }
  const toggleSort = (key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  const arrow = (key) => (sort.key === key ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : '');
  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            {cols.map((f) => (
              <th key={f.key} className={`sortable ${['currency', 'number', 'percent'].includes(f.type) ? 'num' : ''}`} onClick={() => toggleSort(f.key)}>{f.label}{arrow(f.key)}</th>
            ))}
            <th>Owner</th>
            <th className="sortable" onClick={() => toggleSort('updated_at')}>Updated{arrow('updated_at')}</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((r) => (
            <tr key={r.id} className="click" onClick={() => navigate(`/r/${obj.key}/${r.id}`)}>
              {cols.map((f) => (
                <td key={f.key} className={`${f.key === obj.primaryField ? 'title-cell' : ''} ${['currency', 'number', 'percent'].includes(f.type) ? 'num' : ''}`}>
                  {f.key === obj.primaryField
                    ? <Link to={`/r/${obj.key}/${r.id}`} style={{ color: 'inherit' }}>{r.title}</Link>
                    : <FieldValue field={f} value={r.data[f.key]} obj={obj} refs={data.refs} compact />}
                </td>
              ))}
              <td>{userById(r.owner_id)?.name || <span className="muted">—</span>}</td>
              <td className="small muted nowrap">{new Date(r.updated_at).toLocaleDateString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.total > data.items.length && <div className="small muted" style={{ padding: 12 }}>Showing {data.items.length} of {data.total}. Use search to narrow down.</div>}
    </div>
  );
}

function KanbanView({ obj, data, currency, onMove, onNew }) {
  const { userById } = useApp();
  const [over, setOver] = useState(null);
  const dragId = useRef(null);
  const sumField = obj.fields.find((f) => f.type === 'currency' && obj.cardFields.includes(f.key)) || obj.fields.find((f) => f.type === 'currency');
  const cardFields = obj.cardFields.map((k) => obj.fields.find((f) => f.key === k)).filter(Boolean);
  const stageKey = obj.pipeline.field;
  // Records whose stage was removed or renamed in Customize get their own column, so they never disappear.
  const known = new Set(obj.pipeline.stages.map((s) => s.key));
  const hasOrphans = data.items.some((r) => !known.has(r.data[stageKey]));
  const columns = hasOrphans
    ? [...obj.pipeline.stages, { key: '__other', label: 'No stage / old stage', color: 'gray', orphan: true }]
    : obj.pipeline.stages;

  return (
    <div className="kanban">
      {columns.map((s) => {
        const items = s.orphan ? data.items.filter((r) => !known.has(r.data[stageKey])) : data.items.filter((r) => r.data[stageKey] === s.key);
        const total = sumField ? items.reduce((a, r) => a + (Number(r.data[sumField.key]) || 0), 0) : null;
        return (
          <div
            key={s.key}
            className={`k-col ${over === s.key ? 'over' : ''}`}
            onDragOver={(e) => { if (s.orphan) return; e.preventDefault(); setOver(s.key); }}
            onDragLeave={() => setOver((o) => (o === s.key ? null : o))}
            onDrop={(e) => {
              if (s.orphan) return;
              e.preventDefault();
              setOver(null);
              const rec = data.items.find((r) => r.id === dragId.current);
              if (rec && rec.data[stageKey] !== s.key) onMove(rec, s.key);
            }}
          >
            <div className="k-head">
              <span className={`pill dot c-${s.color}`}>{s.label}</span>
              <span className="small muted">{items.length}</span>
              {sumField && <span className="sum">{money(total, currency, { compact: true })}</span>}
            </div>
            <div className="k-list">
              {items.map((r) => (
                <Link
                  key={r.id}
                  to={`/r/${obj.key}/${r.id}`}
                  className="k-card"
                  draggable
                  onDragStart={(e) => { dragId.current = r.id; e.currentTarget.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragEnd={(e) => e.currentTarget.classList.remove('dragging')}
                >
                  <div className="t">{r.title}</div>
                  {cardFields.map((f) => (
                    r.data[f.key] !== null && r.data[f.key] !== undefined && r.data[f.key] !== ''
                      ? <div key={f.key} className="l"><FieldValue field={f} value={r.data[f.key]} obj={obj} refs={data.refs} compact /></div>
                      : null
                  ))}
                  {r.owner_id && (
                    <div className="foot"><span className="avatar sm">{initials(userById(r.owner_id)?.name)}</span>{userById(r.owner_id)?.name}</div>
                  )}
                </Link>
              ))}
              {s.orphan
                ? <div className="small muted" style={{ padding: '4px 6px' }}>Drag these cards to a stage.</div>
                : <button className="btn ghost sm" style={{ justifyContent: 'flex-start' }} onClick={() => onNew(s.key)}>+ Add</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ImportModal({ obj, onClose, onDone }) {
  const { toast } = useApp();
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [runWorkflows, setRunWorkflows] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setCsv(await file.text());
  };

  const sample = [obj.fields.map((f) => f.label).join(','), obj.fields.map((f) => (f.type === 'select' ? f.options[0] : f.type === 'stage' ? obj.pipeline?.stages[0]?.label : '')).join(',')].join('\n');

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await post(`/records/${obj.key}/import`, { csv, runWorkflows });
      setResult(r);
      toast(`${r.created} ${obj.pluralLabel.toLowerCase()} imported`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Import ${obj.pluralLabel.toLowerCase()} from CSV`}
      onClose={result ? onDone : onClose}
      footer={result
        ? <button className="btn primary" onClick={onDone}>Done</button>
        : (<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!csv || busy} onClick={submit}>{busy ? 'Importing…' : 'Import'}</button></>)}
    >
      {result ? (
        <div className="stack">
          <div className="notice"><b>{result.created}</b> added. {result.errorCount ? <span className="tone-danger">{result.errorCount} rows had problems.</span> : 'No problems.'}</div>
          {result.ignoredColumns?.length > 0 && <div className="small muted">Ignored columns: {result.ignoredColumns.join(', ')}</div>}
          {result.errors.length > 0 && (
            <div className="error-box"><ul>{result.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}</ul></div>
          )}
        </div>
      ) : (
        <div className="stack">
          <ErrorBox error={error} />
          <div className="notice">
            The first row must have column names. Use the field names below. Excel or Google Sheets → <b>Download as CSV</b>.
            <div className="mono" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{sample}</div>
          </div>
          <label className="btn" style={{ alignSelf: 'flex-start' }}>
            Choose CSV file
            <input type="file" accept=".csv,text/csv" onChange={onFile} hidden />
          </label>
          {fileName && <div className="small">{fileName} · {Math.max(0, csv.split('\n').filter(Boolean).length - 1)} rows</div>}
          <label className="check"><input type="checkbox" checked={runWorkflows} onChange={(e) => setRunWorkflows(e.target.checked)} /> Run automations for imported records (creates tasks etc.)</label>
        </div>
      )}
    </Modal>
  );
}
