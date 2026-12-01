import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { Link } from '../lib/router.jsx';
import { get } from '../lib/api.js';
import { money, number, formatDate, formatDateTime, phoneDigits } from '../lib/format.js';

export function stageOf(obj, key) {
  return obj?.pipeline?.stages?.find((s) => s.key === key);
}

export function StagePill({ obj, value }) {
  const s = stageOf(obj, value);
  if (!s) return value ? <span className="pill">{value}</span> : null;
  return <span className={`pill dot c-${s.color}`}>{s.label}</span>;
}

/** Read-only display of a field value. */
export function FieldValue({ field, value, obj, refs = {}, compact = false }) {
  const { workspace, userById } = useApp();
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) {
    return compact ? null : <span className="muted">—</span>;
  }
  switch (field.type) {
    case 'currency': return <span className="nowrap">{money(value, workspace.currency)}</span>;
    case 'number': return <span>{number(value)}</span>;
    case 'percent': return <span>{number(value)}%</span>;
    case 'date': return <span className="nowrap">{formatDate(value)}</span>;
    case 'datetime': return <span className="nowrap">{formatDateTime(value)}</span>;
    case 'checkbox': return <span>{value ? '✓ Yes' : 'No'}</span>;
    case 'email': return <a href={`mailto:${value}`} onClick={(e) => e.stopPropagation()}>{value}</a>;
    case 'url':
      // Only real web links become clickable (blocks "javascript:" links in old data).
      if (!/^https?:\/\//i.test(String(value))) return <span>{String(value)}</span>;
      return <a href={value} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}>{value.replace(/^https?:\/\//, '')}</a>;
    case 'phone': {
      const digits = phoneDigits(value);
      return (
        <span className="row" style={{ gap: 6, display: 'inline-flex' }}>
          <a href={`tel:${value}`} onClick={(e) => e.stopPropagation()}>{value}</a>
          {!compact && digits.length >= 10 && (
            <a className="pill c-green" href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} title="Open WhatsApp chat">WhatsApp</a>
          )}
        </span>
      );
    }
    case 'select': return <span className="pill">{value}</span>;
    case 'multiselect': // old values can be plain text if the field type was changed later
      return <span className="chips">{(Array.isArray(value) ? value : [value]).map((v) => <span key={String(v)} className="pill">{String(v)}</span>)}</span>;
    case 'stage': return <StagePill obj={obj} value={value} />;
    case 'user': return <span>{userById(value)?.name || 'Unknown user'}</span>;
    case 'relation': {
      const ref = refs[value];
      return <Link to={`/r/${field.object}/${value}`} onClick={(e) => e.stopPropagation()}>{ref?.title || `#${value}`}</Link>;
    }
    case 'textarea': return <span style={{ whiteSpace: compact ? 'nowrap' : 'pre-wrap' }}>{value}</span>;
    default: return <span>{String(value)}</span>;
  }
}

/** Form input for a field. `value` is the stored value; onChange gets the new raw value. */
export function FieldInput({ field, value, onChange, obj, refs = {}, autoFocus }) {
  const { users } = useApp();
  const common = { id: `f-${field.key}`, autoFocus };
  switch (field.type) {
    case 'textarea':
      return <textarea className="textarea" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'number': case 'currency': case 'percent':
      return <input className="input" type="number" step="any" inputMode="decimal" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'date':
      return <input className="input" type="date" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'datetime': {
      const local = value ? toLocalInput(value) : '';
      return <input className="input" type="datetime-local" {...common} value={local} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : '')} />;
    }
    case 'email':
      return <input className="input" type="email" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'phone':
      return <input className="input" type="tel" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="+91 …" />;
    case 'url':
      return <input className="input" type="url" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="https://" />;
    case 'checkbox':
      return <label className="check"><input type="checkbox" {...common} checked={!!value} onChange={(e) => onChange(e.target.checked)} /> {field.label}</label>;
    case 'select':
      return (
        <select className="select" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    case 'multiselect': {
      const list = Array.isArray(value) ? value : [];
      return (
        <div className="chips">
          {field.options.map((o) => (
            <button type="button" key={o} className={`chip-toggle ${list.includes(o) ? 'on' : ''}`}
              onClick={() => onChange(list.includes(o) ? list.filter((x) => x !== o) : [...list, o])}>{o}</button>
          ))}
        </div>
      );
    }
    case 'stage':
      return (
        <select className="select" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          {(obj?.pipeline?.stages || []).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      );
    case 'user':
      return (
        <select className="select" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')}>
          <option value="">—</option>
          {users.filter((u) => u.active || u.id === value).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      );
    case 'relation':
      return <RelationPicker field={field} value={value} onChange={onChange} initialTitle={refs[value]?.title} />;
    default:
      return <input className="input" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

function toLocalInput(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/** Search-as-you-type picker for linking to a record in another object. */
export function RelationPicker({ field, value, onChange, initialTitle }) {
  const { objectByKey } = useApp();
  const target = objectByKey(field.object);
  const [title, setTitle] = useState(initialTitle || '');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const box = useRef(null);

  useEffect(() => {
    if (value && !initialTitle && !title) {
      get(`/records/${field.object}/${value}`).then((r) => setTitle(r.record.title)).catch(() => {});
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      get(`/lookup/${field.object}?q=${encodeURIComponent(q)}`).then(setItems).catch(() => setItems([]));
    }, 150);
    return () => clearTimeout(t);
  }, [q, open, field.object]);

  useEffect(() => {
    const onDoc = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  if (value && !open) {
    return (
      <div className="row">
        <div className="input row" style={{ alignItems: 'center' }}>
          <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{target?.icon} {title || `#${value}`}</span>
        </div>
        <button type="button" className="btn sm" onClick={() => { setOpen(true); setQ(''); }}>Change</button>
        <button type="button" className="btn sm ghost" onClick={() => { onChange(''); setTitle(''); }} aria-label="Remove link">✕</button>
      </div>
    );
  }
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <input className="input" placeholder={`Search ${target?.pluralLabel || field.object}…`} value={q}
        onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} />
      {open && (
        <div className="gsearch-results" style={{ zIndex: 120 }}>
          {items.length === 0 && <div className="small muted" style={{ padding: 10 }}>No {target?.pluralLabel || 'records'} found</div>}
          {items.map((it) => (
            <a key={it.id} href="#" onClick={(e) => { e.preventDefault(); onChange(it.id); setTitle(it.title); setOpen(false); }}>
              <span>{target?.icon}</span><span className="grow">{it.title}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
