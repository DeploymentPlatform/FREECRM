import { useEffect, useState } from 'react';
import { useApp } from '../App.jsx';
import { get, patch } from '../lib/api.js';
import { Link } from '../lib/router.jsx';
import { money, number, timeAgo, dueInfo } from '../lib/format.js';
import { Bars } from '../components/Charts.jsx';
import { Empty, Loading, ErrorBox } from '../components/Modal.jsx';

const ACT_ICONS = { created: '✨', updated: '✏️', stage: '➡️', note: '📝', task: '✅', workflow: '⚡', email: '✉️' };

export default function Dashboard() {
  const { user, workspace, objectByKey, toast } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = () => get('/dashboard').then(setData).catch(setError);
  useEffect(() => { load(); }, []);

  const complete = async (t) => {
    await patch(`/tasks/${t.id}`, { done: true });
    toast('Task done 🎉');
    load();
  };

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const stats = data.widgets.filter((w) => ['count', 'sum', 'avg'].includes(w.type));
  const charts = data.widgets.filter((w) => ['by_stage', 'group'].includes(w.type));

  const fmt = (w) => {
    if (w.error) return '—';
    if (w.type === 'count') return number(w.value);
    return w.fieldType === 'currency' ? money(w.value, workspace.currency, { compact: w.value >= 100000 }) : number(w.value, { compact: true });
  };

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>{greet}, {user.name.split(' ')[0]} 👋</h1>
          <div className="sub">
            {data.myTasks.length ? `You have ${data.myTasks.length} open task${data.myTasks.length > 1 ? 's' : ''}` : 'No open tasks. Nice!'}
            {data.overdue ? <span className="tone-danger"> · {data.overdue} overdue</span> : null}
          </div>
        </div>
      </div>

      {stats.length > 0 && (
        <div className="grid stats">
          {stats.map((w, i) => (
            <Link key={i} to={`/o/${w.object}`} className="card stat" style={{ color: 'inherit', textDecoration: 'none' }}>
              <div className="k">{w.label}</div>
              <div className="v">{fmt(w)}</div>
              <div className="s">{w.objectLabel}</div>
            </Link>
          ))}
        </div>
      )}

      {charts.length > 0 && (
        <div className="grid charts">
          {charts.map((w, i) => (
            <div key={i} className="card">
              <div className="card-head"><h3 className="grow">{w.label}</h3><Link className="small" to={`/o/${w.object}`}>Open</Link></div>
              <div className="card-body">
                {w.error ? <div className="small muted">{w.error}</div>
                  : <Bars series={w.series || []} showValue={w.type === 'by_stage' && w.series?.some((s) => s.value)} fieldType={w.fieldType} />}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid two">
        <div className="card">
          <div className="card-head"><h3 className="grow">My tasks</h3><Link className="small" to="/tasks">See all</Link></div>
          <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {data.myTasks.length === 0 && <Empty icon="🎉" title="All clear">New tasks from automations will show up here.</Empty>}
            {data.myTasks.map((t) => {
              const due = dueInfo(t.due_at);
              return (
                <div key={t.id} className="task-row">
                  <input type="checkbox" onChange={() => complete(t)} aria-label={`Mark ${t.title} done`} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="task-title">{t.title}</div>
                    <div className="small row wrap" style={{ gap: 8 }}>
                      <span className={`tone-${due.tone}`}>{due.label}</span>
                      {t.record_id && <Link to={`/r/${t.record_object}/${t.record_id}`}>{objectByKey(t.record_object)?.icon} {t.record_title}</Link>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h3 className="grow">Recent activity</h3></div>
          <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {data.recent.length === 0 && <Empty icon="🕊️" title="Nothing yet">Add your first record to get started.</Empty>}
            <ul className="timeline">
              {data.recent.map((a) => (
                <li key={a.id}>
                  <span className="tl-ico">{ACT_ICONS[a.type] || '•'}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div>
                      {a.record_id ? <Link to={`/r/${a.record_object}/${a.record_id}`} style={{ fontWeight: 600 }}>{a.record_title}</Link> : null}
                      <span className="muted"> · {a.message}</span>
                    </div>
                    <div className="small muted">{a.user_name || 'Automation'} · {timeAgo(a.created_at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="grid stats">
        {data.totals.map((t) => (
          <Link key={t.object} to={`/o/${t.object}`} className="card stat row" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span style={{ fontSize: 22 }}>{t.icon}</span>
            <div><div className="k">{t.label}</div><div style={{ fontWeight: 700, fontSize: 18 }}>{t.count}</div></div>
          </Link>
        ))}
      </div>
    </div>
  );
}
