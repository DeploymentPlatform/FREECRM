import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { get, patch, post } from '../../lib/api.js';
import { initials } from '../../lib/format.js';
import Modal, { ErrorBox } from '../../components/Modal.jsx';

export default function Team() {
  const { users, user: me, setUsers, toast } = useApp();
  const [adding, setAdding] = useState(false);

  const refresh = async () => setUsers(await get('/users'));
  const change = async (u, body, msg) => {
    try { await patch(`/users/${u.id}`, body); toast(msg); refresh(); } catch (e) { toast(e.message, 'error'); }
  };
  const resetPassword = (u) => {
    const pw = window.prompt(`New password for ${u.name} (at least 8 characters). Share it with them privately.`);
    if (pw) change(u, { password: pw }, 'Password changed');
  };

  return (
    <div className="card">
      <div className="card-head"><h2 className="grow">Team</h2><button className="btn primary sm" onClick={() => setAdding(true)}>+ Add team member</button></div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><span className="row"><span className="avatar sm">{initials(u.name)}</span><b>{u.name}</b>{u.id === me.id && <span className="pill">you</span>}</span></td>
                <td>{u.email}</td>
                <td>
                  <select className="select sm" style={{ width: 120 }} value={u.role} onChange={(e) => change(u, { role: e.target.value }, 'Role changed')} aria-label="Role">
                    <option value="admin">Admin</option><option value="member">Member</option>
                  </select>
                </td>
                <td>{u.active ? <span className="pill c-green">Active</span> : <span className="pill">Turned off</span>}</td>
                <td className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn sm" onClick={() => resetPassword(u)}>Reset password</button>
                  {u.id !== me.id && (
                    <button className="btn sm" onClick={() => change(u, { active: !u.active }, u.active ? 'Account turned off' : 'Account turned on')}>{u.active ? 'Turn off' : 'Turn on'}</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card-body small muted">Admins can change settings and automations. Members can work with records and tasks.</div>
      {adding && <AddUser onClose={() => setAdding(false)} onDone={() => { setAdding(false); refresh(); }} />}
    </div>
  );
}

function AddUser({ onClose, onDone }) {
  const { toast } = useApp();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'member' });
  const [error, setError] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async () => {
    setError(null);
    try { await post('/users', form); toast(`${form.name} added`); onDone(); } catch (e) { setError(e); }
  };
  return (
    <Modal title="Add team member" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={submit}>Add</button></>}>
      <div className="stack">
        <ErrorBox error={error} />
        <div className="form-grid">
          <div><label className="label" htmlFor="u-name">Name</label><input id="u-name" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus /></div>
          <div><label className="label" htmlFor="u-email">Email</label><input id="u-email" className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></div>
          <div><label className="label" htmlFor="u-pw">Password</label><input id="u-pw" className="input" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} /></div>
          <div>
            <label className="label" htmlFor="u-role">Role</label>
            <select id="u-role" className="select" value={form.role} onChange={(e) => set('role', e.target.value)}><option value="member">Member</option><option value="admin">Admin</option></select>
          </div>
        </div>
        <div className="help">Share the email and password with them privately. They can change the password in My account.</div>
      </div>
    </Modal>
  );
}
