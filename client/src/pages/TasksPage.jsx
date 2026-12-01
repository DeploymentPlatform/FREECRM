import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../App.jsx';
import { get, patch, del } from '../lib/api.js';
import { dueInfo } from '../lib/format.js';
import { TaskList, NewTaskForm } from './RecordPage.jsx';
import { Empty, ErrorBox, Loading } from '../components/Modal.jsx';

const GROUPS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'none', label: 'No due date' },
];

export default function TasksPage() {
  const { toast } = useApp();
  const [scope, setScope] = useState('mine');
  const [status, setStatus] = useState('open');
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    get(`/tasks?scope=${scope}&status=${status}`).then(setTasks).catch(setError);
  }, [scope, status]);
  useEffect(() => { load(); }, [load]);

  const toggle = async (t) => {
    await patch(`/tasks/${t.id}`, { done: !t.done });
    if (!t.done) toast('Task done 🎉');
    load();
  };
  const remove = async (t) => { if (window.confirm('Delete this task?')) { await del(`/tasks/${t.id}`); load(); } };

  return (
    <div>
      <div className="page-head">
        <span style={{ fontSize: 26 }}>✅</span>
        <div><h1>Tasks</h1><div className="sub">Calls, visits and follow-ups. Automations add tasks here for you.</div></div>
      </div>
      <div className="toolbar">
        <div className="btn-group" role="group" aria-label="Whose tasks">
          <button className={`btn sm ${scope === 'mine' ? 'active' : ''}`} onClick={() => setScope('mine')}>Mine</button>
          <button className={`btn sm ${scope === 'all' ? 'active' : ''}`} onClick={() => setScope('all')}>Everyone</button>
        </div>
        <div className="btn-group" role="group" aria-label="Status">
          <button className={`btn sm ${status === 'open' ? 'active' : ''}`} onClick={() => setStatus('open')}>Open</button>
          <button className={`btn sm ${status === 'done' ? 'active' : ''}`} onClick={() => setStatus('done')}>Done</button>
        </div>
      </div>
      <div className="card"><div className="card-body"><NewTaskForm onCreated={load} /></div></div>
      <div style={{ height: 16 }} />
      <ErrorBox error={error} />
      {!tasks && !error && <Loading />}
      {tasks && tasks.length === 0 && <div className="card"><Empty icon="🎉" title={status === 'open' ? 'Nothing to do' : 'No finished tasks yet'} /></div>}
      {tasks && tasks.length > 0 && status === 'done' && (
        <div className="card"><div className="card-body"><TaskList tasks={tasks} onToggle={toggle} onDelete={remove} showRecord /></div></div>
      )}
      {tasks && tasks.length > 0 && status === 'open' && (
        <div className="stack">
          {GROUPS.map((g) => {
            const list = tasks.filter((t) => dueInfo(t.due_at).group === g.key);
            if (!list.length) return null;
            return (
              <div className="card" key={g.key}>
                <div className="card-head"><h3 className={g.key === 'overdue' ? 'tone-danger' : ''}>{g.label}</h3><span className="small muted">{list.length}</span></div>
                <div className="card-body" style={{ paddingTop: 2, paddingBottom: 2 }}><TaskList tasks={list} onToggle={toggle} onDelete={remove} showRecord /></div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
