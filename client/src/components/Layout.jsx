import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { Link, navigate } from '../lib/router.jsx';
import { get, post } from '../lib/api.js';
import { initials } from '../lib/format.js';
import { PROJECT_URL } from '../lib/project.js';

export default function Layout({ path, children }) {
  const { config, workspace, user, isAdmin } = useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [path]);

  const is = (p) => (p === '/' ? path === '/' : path === p || path.startsWith(`${p}/`));
  const objectActive = (key) => path === `/o/${key}` || path.startsWith(`/r/${key}/`);

  const logout = async () => {
    await post('/auth/logout');
    window.location.href = '/';
  };

  return (
    <div className="app">
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-logo">S</div>
          <div>
            <div className="brand-name">Sahaya CRM</div>
            <div className="brand-sub" title={workspace?.name}>{workspace?.name}</div>
          </div>
        </div>
        <nav className="nav">
          <Link to="/" className={is('/') ? 'active' : ''}><span className="ico">🏠</span>Home</Link>
          <Link to="/tasks" className={is('/tasks') ? 'active' : ''}><span className="ico">✅</span>My tasks</Link>
          <div className="nav-section">Records</div>
          {config.objects.map((o) => (
            <Link key={o.key} to={`/o/${o.key}`} className={objectActive(o.key) ? 'active' : ''}>
              <span className="ico">{o.icon}</span>{o.pluralLabel}
            </Link>
          ))}
          <div className="nav-section">Workspace</div>
          {isAdmin && <Link to="/settings/customize" className={is('/settings/customize') ? 'active' : ''}><span className="ico">🧩</span>Customize</Link>}
          {isAdmin && <Link to="/settings/workflows" className={is('/settings/workflows') ? 'active' : ''}><span className="ico">⚡</span>Automations</Link>}
          <Link to={isAdmin ? '/settings/general' : '/settings/account'} className={is('/settings') && !is('/settings/customize') && !is('/settings/workflows') ? 'active' : ''}>
            <span className="ico">⚙️</span>Settings
          </Link>
          <a href={PROJECT_URL} target="_blank" rel="noreferrer noopener"><span className="ico">💬</span>Help &amp; community</a>
        </nav>
        <div className="sidebar-foot">
          <div className="user-chip">
            <div className="avatar">{initials(user.name)}</div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</div>
              <div className="small muted">{user.role === 'admin' ? 'Admin' : 'Member'}</div>
            </div>
            <button className="btn ghost sm" onClick={logout} title="Log out">Log out</button>
          </div>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="btn icon ghost menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
          <GlobalSearch />
          <div className="spacer" />
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [show, setShow] = useState(false);
  const [sel, setSel] = useState(0);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return undefined; }
    const t = setTimeout(async () => {
      try { setResults(await get(`/search?q=${encodeURIComponent(q.trim())}`)); setSel(0); } catch { /* ignore */ }
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e) => { if (!boxRef.current?.contains(e.target)) setShow(false); };
    const onKey = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);

  const go = (r) => {
    setShow(false);
    setQ('');
    navigate(`/r/${r.object}/${r.id}`);
  };

  return (
    <div className="gsearch" ref={boxRef}>
      <span className="s-ico">⌕</span>
      <input
        ref={inputRef}
        className="input"
        placeholder="Search everything…  (press /)"
        value={q}
        onChange={(e) => { setQ(e.target.value); setShow(true); }}
        onFocus={() => setShow(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter' && results[sel]) go(results[sel]);
          if (e.key === 'Escape') { setShow(false); e.target.blur(); }
        }}
        aria-label="Search"
      />
      {show && q.trim().length >= 2 && (
        <div className="gsearch-results">
          {results.length === 0 && <div className="small muted" style={{ padding: 10 }}>No matches</div>}
          {results.map((r, i) => (
            <a key={r.id} href={`/r/${r.object}/${r.id}`} className={i === sel ? 'sel' : ''} onClick={(e) => { e.preventDefault(); go(r); }}>
              <span>{r.icon}</span>
              <span className="grow" style={{ fontWeight: 550 }}>{r.title}</span>
              <span className="small muted">{r.objectLabel}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
