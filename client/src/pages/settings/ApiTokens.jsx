import { useEffect, useState } from 'react';
import { useApp } from '../../App.jsx';
import { get, post, del } from '../../lib/api.js';
import { timeAgo } from '../../lib/format.js';
import { ErrorBox } from '../../components/Modal.jsx';

export default function ApiTokens() {
  const { config, toast } = useApp();
  const [tokens, setTokens] = useState([]);
  const [name, setName] = useState('');
  const [scope, setScope] = useState('create');
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);

  const load = () => get('/tokens').then(setTokens).catch(setError);
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await post('/tokens', { name, scope });
      setCreated(r.token);
      setName('');
      load();
    } catch (err) { setError(err); }
  };
  const revoke = async (t) => {
    if (!window.confirm(`Delete the token "${t.name}"? Apps using it will stop working.`)) return;
    await del(`/tokens/${t.id}`);
    toast('Token deleted');
    load();
  };

  const obj = config.objects[0];
  const exampleBody = Object.fromEntries(obj.fields.filter((f) => f.required || f.key === obj.primaryField).map((f) => [f.key, f.type === 'phone' ? '+91 90000 00000' : 'Example']));
  const origin = window.location.origin;

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head"><h2 className="grow">API tokens</h2></div>
        <div className="card-body stack">
          <div className="small muted">Use a token to send leads from your website, Facebook lead forms (through Zapier / Make / n8n) or any other app.</div>
          <ErrorBox error={error} />
          <form className="row wrap" onSubmit={create}>
            <input className="input grow" style={{ minWidth: 200 }} placeholder='Token name, e.g. "Website form"' value={name} onChange={(e) => setName(e.target.value)} />
            <select className="select" style={{ width: 'auto' }} value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Access">
              <option value="create">Add records only (safe for website forms)</option>
              <option value="full">Full access (read, change and delete everything)</option>
            </select>
            <button className="btn primary" disabled={!name.trim()}>Create token</button>
          </form>
          <div className="small muted">
            Use <b>Add records only</b> for website forms and lead ads. Never put a <b>Full access</b> token in website code:
            anyone who sees it could read and delete all your data. Use full access only for trusted tools like Zapier, Make or n8n.
          </div>
          {created && (
            <div className="notice">
              <b>Copy this token now. It will not be shown again.</b>
              <div className="row" style={{ marginTop: 8 }}>
                <code className="mono grow" style={{ overflowWrap: 'anywhere' }}>{created}</code>
                <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(created); toast('Copied'); }}>Copy</button>
              </div>
            </div>
          )}
          {tokens.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Name</th><th>Access</th><th>Starts with</th><th>Last used</th><th /></tr></thead>
              <tbody>
                {tokens.map((t) => (
                  <tr key={t.id}>
                    <td><b>{t.name}</b></td>
                    <td>{t.scope === 'full' ? <span className="pill c-orange">Full access</span> : <span className="pill c-green">Add records only</span>}</td>
                    <td className="mono">{t.prefix}…</td>
                    <td className="small muted">{t.last_used_at ? timeAgo(t.last_used_at) : 'never'}</td>
                    <td style={{ textAlign: 'right' }}><button className="btn sm danger" onClick={() => revoke(t)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      </div>
      <div className="card">
        <div className="card-head"><h2>Example: add a {obj.label.toLowerCase()} from another app</h2></div>
        <div className="card-body">
          <pre className="mono" style={{ whiteSpace: 'pre-wrap', margin: 0, background: 'var(--surface-2)', padding: 12, borderRadius: 8 }}>
{`curl -X POST ${origin}/api/records/${obj.key} \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(exampleBody)}'`}
          </pre>
          <div className="small muted" style={{ marginTop: 10 }}>
            Other useful endpoints: <code className="mono">GET /api/records/{'{list}'}</code>, <code className="mono">PATCH /api/records/{'{list}'}/{'{id}'}</code>, <code className="mono">POST /api/tasks</code>. See docs/API.md.
            Automations run for records created through the API too.
          </div>
        </div>
      </div>
    </div>
  );
}
