import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { put } from '../../lib/api.js';
import { ErrorBox } from '../../components/Modal.jsx';

export default function General() {
  const { workspace, setWorkspace, toast } = useApp();
  const [name, setName] = useState(workspace.name);
  const [currency, setCurrency] = useState(workspace.currency);
  const [error, setError] = useState(null);

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await put('/settings', { businessName: name, currency });
      setWorkspace(r.workspace);
      toast('Saved');
    } catch (err) { setError(err); }
  };

  return (
    <form className="card" onSubmit={save}>
      <div className="card-head"><h2>Business</h2></div>
      <div className="card-body stack" style={{ maxWidth: 520 }}>
        <ErrorBox error={error} />
        <div>
          <label className="label" htmlFor="g-name">Business name</label>
          <input id="g-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="g-cur">Currency</label>
          <input id="g-cur" className="input" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} style={{ width: 120 }} />
          <div className="help">3 letter code, like INR, USD, AED.</div>
        </div>
        <div className="notice small">
          Current template: <b>{workspace.templateId || 'none'}</b>. To change fields and stages go to <b>Customize fields</b>.
        </div>
        <div><button className="btn primary">Save</button></div>
      </div>
    </form>
  );
}
