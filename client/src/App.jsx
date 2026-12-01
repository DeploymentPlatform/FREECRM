import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get } from './lib/api.js';
import { match, useLocation } from './lib/router.jsx';
import Layout from './components/Layout.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Setup from './pages/Setup.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ObjectPage from './pages/ObjectPage.jsx';
import RecordPage from './pages/RecordPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import Settings from './pages/settings/Settings.jsx';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export default function App() {
  const [state, setState] = useState({ loading: true });
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, type = 'info') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      const me = await get('/auth/me');
      if (me.user) {
        const users = await get('/users');
        setState({ loading: false, user: me.user, workspace: me.workspace, config: me.config, users });
      } else {
        setState({ loading: false, user: null, setupDone: me.setupDone });
      }
    } catch (e) {
      setState({ loading: false, user: null, error: e.message });
    }
  }, []);

  useEffect(() => {
    load();
    const onLogout = () => setState((s) => ({ ...s, user: null, setupDone: true }));
    window.addEventListener('sahaya:logout', onLogout);
    return () => window.removeEventListener('sahaya:logout', onLogout);
  }, [load]);

  const ctx = useMemo(() => ({
    ...state,
    toast,
    reload: load,
    setConfig: (config, workspace) => setState((s) => ({ ...s, config, workspace: workspace || s.workspace })),
    setWorkspace: (workspace) => setState((s) => ({ ...s, workspace })),
    setUsers: (users) => setState((s) => ({ ...s, users })),
    isAdmin: state.user?.role === 'admin',
    objectByKey: (key) => state.config?.objects.find((o) => o.key === key),
    userById: (id) => state.users?.find((u) => u.id === id),
  }), [state, toast, load]);

  let body;
  if (state.loading) body = <div className="auth-wrap"><span className="spinner" /></div>;
  else if (state.error) body = <div className="auth-wrap"><div className="error-box">Could not reach the server: {state.error}</div></div>;
  else if (!state.user) body = state.setupDone ? <Login onDone={load} /> : <Setup onDone={load} />;
  else body = <Routes />;

  return (
    <AppCtx.Provider value={ctx}>
      <ErrorBoundary>{body}</ErrorBoundary>
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}
      </div>
    </AppCtx.Provider>
  );
}

function Routes() {
  const { path } = useLocation();
  let page;
  let m;
  if (path === '/' || path === '') page = <Dashboard />;
  else if ((m = match('/o/:object', path))) page = <ObjectPage key={m.object} objectKey={m.object} />;
  else if ((m = match('/r/:object/:id', path))) page = <RecordPage key={`${m.object}-${m.id}`} objectKey={m.object} id={m.id} />;
  else if (path === '/tasks') page = <TasksPage />;
  else if (path === '/settings' || (m = match('/settings/:tab', path))) page = <Settings tab={m?.tab || 'general'} />;
  else page = <div className="empty"><div className="e-ico">🧭</div><h3>Page not found</h3></div>;
  return <Layout path={path}><ErrorBoundary key={path}>{page}</ErrorBoundary></Layout>;
}
