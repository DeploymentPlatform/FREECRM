import { useState } from 'react';
import { useApp } from '../App.jsx';
import { post, patch } from '../lib/api.js';
import Modal, { ErrorBox } from './Modal.jsx';
import { FieldInput } from './Fields.jsx';

/**
 * Create or edit a record.
 * Pass `record` to edit. Pass `preset` ({field: value}) to pre-fill a new record, e.g. a link to a parent.
 */
export default function RecordForm({ obj, record, preset = {}, refs = {}, onClose, onSaved }) {
  const { users, user, toast } = useApp();
  const editing = !!record;
  const [values, setValues] = useState(() => {
    if (editing) return { ...record.data };
    const v = {};
    for (const f of obj.fields) if (f.default !== undefined) v[f.key] = f.default;
    return { ...v, ...preset };
  });
  const [ownerId, setOwnerId] = useState(editing ? record.owner_id ?? '' : user.id);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (key, v) => setValues((s) => ({ ...s, [key]: v }));

  const submit = async (e) => {
    e?.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { ...values, owner_id: ownerId === '' ? null : Number(ownerId) };
      const saved = editing ? await patch(`/records/${obj.key}/${record.id}`, body) : await post(`/records/${obj.key}`, body);
      toast(editing ? 'Saved' : `${obj.label} added`);
      onSaved?.(saved);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const wideTypes = new Set(['textarea', 'multiselect']);

  return (
    <Modal
      title={editing ? `Edit ${obj.label.toLowerCase()}` : `New ${obj.label.toLowerCase()}`}
      onClose={onClose}
      footer={(
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={submit} disabled={saving}>{saving ? 'Saving…' : editing ? 'Save' : `Add ${obj.label.toLowerCase()}`}</button>
        </>
      )}
    >
      <form onSubmit={submit} className="stack">
        <ErrorBox error={error} />
        <div className="form-grid">
          {obj.fields.map((f, i) => (
            <div key={f.key} className={`field ${wideTypes.has(f.type) || f.type === 'relation' ? 'full' : ''}`}>
              {f.type !== 'checkbox' && (
                <label className="label" htmlFor={`f-${f.key}`}>{f.label}{f.required && <span className="req">*</span>}</label>
              )}
              <FieldInput field={f} value={values[f.key]} onChange={(v) => set(f.key, v)} obj={obj} refs={refs} autoFocus={i === 0} />
              {f.help && <div className="help">{f.help}</div>}
            </div>
          ))}
          <div className="field">
            <label className="label" htmlFor="f-owner">Owner</label>
            <select id="f-owner" className="select" value={ownerId ?? ''} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">Nobody</option>
              {users.filter((u) => u.active || u.id === ownerId).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
