import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { patch } from '../../lib/api.js';
import { ErrorBox } from '../../components/Modal.jsx';

export default function Account() {
  const { user, reload, toast } = useApp();
  const [name, setName] = useState(user.name);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await patch(`/users/${user.id}`, { name, ...(password ? { password } : {}) });
      setPassword('');
      toast('Saved');
      reload();
    } catch (err) { setError(err); }
  };

  return (
    <form className="card" onSubmit={save}>
      <div className="card-head"><h2>My account</h2></div>
      <div className="card-body stack" style={{ maxWidth: 460 }}>
        <ErrorBox error={error} />
        <div><label className="label" htmlFor="a-name">Name</label><input id="a-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label className="label">Email</label><div>{user.email}</div></div>
        <div>
          <label className="label" htmlFor="a-pw">New password</label>
          <input id="a-pw" className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave empty to keep the current one" />
        </div>
        <div><button className="btn primary">Save</button></div>
      </div>
    </form>
  );
}
