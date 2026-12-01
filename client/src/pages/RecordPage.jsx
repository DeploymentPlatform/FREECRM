import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../App.jsx';
import { get, patch, post, del } from '../lib/api.js';
import { Link, navigate } from '../lib/router.jsx';
import { timeAgo, formatDateTime, dueInfo, todayStr } from '../lib/format.js';
import { FieldValue } from '../components/Fields.jsx';
import RecordForm from '../components/RecordForm.jsx';
import { Empty, ErrorBox, Loading } from '../components/Modal.jsx';

const ACT_ICONS = { created: '✨', updated: '✏️', stage: '➡️', note: '📝', task: '✅', workflow: '⚡', email: '✉️' };

export default function RecordPage({ objectKey, id }) {
  const { objectByKey, userById, toast } = useApp();
  const obj = objectByKey(objectKey);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState('activity');
  const [creatingRelated, setCreatingRelated] = useState(null);

  const load = useCallback(async () => {
    try { setData(await get(`/records/${objectKey}/${id}`)); } catch (e) { setError(e); }
  }, [objectKey, id]);
  useEffect(() => { load(); }, [load]);

  if (!obj) return <Empty icon="🤔" title="Unknown list" />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;

  const { record, refs, related, activities, notes, tasks } = data;
  const stageField = obj.fields.find((f) => f.type === 'stage');
  const stages = obj.pipeline?.stages || [];
  const currentIdx = stages.findIndex((s) => s.key === record.data[stageField?.key]);

  const setStage = async (key) => {
    if (key === record.data[stageField.key]) return;
    try {
      await patch(`/records/${obj.key}/${record.id}`, { [stageField.key]: key });
      toast(`Moved to ${stages.find((s) => s.key === key)?.label}`);
      load();
    } catch (e) { toast(e.message, 'error'); }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${record.title}"? Its notes, tasks and history will also be deleted. This cannot be undone.`)) return;
    await del(`/records/${obj.key}/${record.id}`);
    toast('Deleted');
    navigate(`/o/${obj.key}`);
  };

  const openTasks = tasks.filter((t) => !t.done).length;
  const relatedCount = related.reduce((a, r) => a + r.items.length, 0);

  return (
    <div>
      <div className="small" style={{ marginBottom: 8 }}>
        <Link to={`/o/${obj.key}`}>{obj.icon} {obj.pluralLabel}</Link>
      </div>
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <h1 style={{ overflowWrap: 'anywhere' }}>{record.title}</h1>
          <div className="sub">{obj.label} · added {timeAgo(record.created_at)} · owner {userById(record.owner_id)?.name || 'nobody'}</div>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => setEditing(true)}>Edit</button>
        <button className="btn danger" onClick={remove}>Delete</button>
      </div>

      {stageField && stages.length > 0 && (
        <div className="stagebar" role="group" aria-label="Stage">
          {stages.map((s, i) => {
            const cur = i === currentIdx;
            const isLost = s.type === 'lost';
            const done = !cur && currentIdx > i && !isLost && stages[currentIdx]?.type !== 'lost';
            return (
              <button key={s.key} className={`${cur ? 'current' : ''} ${done ? 'done' : ''} ${isLost ? 'lost' : ''}`} onClick={() => setStage(s.key)}>
                {done ? '✓ ' : ''}{s.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="record-layout">
        <div className="card details">
          <div className="card-head"><h3 className="grow">Details</h3><button className="btn sm ghost" onClick={() => setEditing(true)}>Edit</button></div>
          <dl>
            {obj.fields.filter((f) => f.type !== 'stage').map((f) => (
              <div className="d-row" key={f.key}>
                <dt>{f.label}</dt>
                <dd><FieldValue field={f} value={record.data[f.key]} obj={obj} refs={refs} /></dd>
              </div>
            ))}
            <div className="d-row"><dt>Owner</dt><dd>{userById(record.owner_id)?.name || <span className="muted">—</span>}</dd></div>
            <div className="d-row"><dt>Updated</dt><dd className="small">{formatDateTime(record.updated_at)}</dd></div>
          </dl>
        </div>

        <div className="card">
          <div className="tabs" role="tablist">
            <button className={tab === 'activity' ? 'active' : ''} onClick={() => setTab('activity')}>Activity</button>
            <button className={tab === 'notes' ? 'active' : ''} onClick={() => setTab('notes')}>Notes<span className="n">{notes.length}</span></button>
            <button className={tab === 'tasks' ? 'active' : ''} onClick={() => setTab('tasks')}>Tasks<span className="n">{openTasks}</span></button>
            {related.length > 0 && <button className={tab === 'related' ? 'active' : ''} onClick={() => setTab('related')}>Linked<span className="n">{relatedCount}</span></button>}
          </div>
          <div className="card-body">
            {tab === 'activity' && <Activity activities={activities} />}
            {tab === 'notes' && <Notes record={record} obj={obj} notes={notes} onChange={load} />}
            {tab === 'tasks' && <Tasks record={record} tasks={tasks} onChange={load} />}
            {tab === 'related' && (
              <div className="stack">
                {related.map((g) => {
                  const relObj = objectByKey(g.object);
                  return (
                    <div key={`${g.object}-${g.field}`}>
                      <div className="row" style={{ marginBottom: 6 }}>
                        <h3 className="grow">{relObj.icon} {g.label}</h3>
                        <button className="btn sm" onClick={() => setCreatingRelated({ obj: relObj, preset: { [g.field]: record.id } })}>+ Add</button>
                      </div>
                      {g.items.length === 0 ? <div className="small muted">None yet</div> : (
                        <div className="stack tight">
                          {g.items.map((r) => (
                            <Link key={r.id} to={`/r/${g.object}/${r.id}`} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', color: 'inherit' }}>
                              <span className="grow" style={{ fontWeight: 550 }}>{r.title}</span>
                              {relObj.fields.filter((f) => f.key !== relObj.primaryField && f.key !== g.field && relObj.listColumns.includes(f.key)).slice(0, 2).map((f) => (
                                <span key={f.key} className="small"><FieldValue field={f} value={r.data[f.key]} obj={relObj} compact /></span>
                              ))}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {editing && <RecordForm obj={obj} record={record} refs={refs} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
      {creatingRelated && (
        <RecordForm obj={creatingRelated.obj} preset={creatingRelated.preset} refs={{ [record.id]: { title: record.title } }}
          onClose={() => setCreatingRelated(null)} onSaved={() => { setCreatingRelated(null); load(); }} />
      )}
    </div>
  );
}

function Activity({ activities }) {
  if (!activities.length) return <div className="small muted">No activity yet.</div>;
  return (
    <ul className="timeline">
      {activities.map((a) => (
        <li key={a.id}>
          <span className="tl-ico">{ACT_ICONS[a.type] || '•'}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div>{a.message}</div>
            {a.meta?.changes && (
              <div className="small muted">
                {a.meta.changes.map((c) => <div key={c.field}>{c.label}: {c.from || '—'} → {c.to || '—'}</div>)}
              </div>
            )}
            {a.type === 'workflow' && a.meta?.message && <div className="small muted">{a.meta.message}</div>}
            <div className="small muted">{a.user_name || 'Automation'} · {timeAgo(a.created_at)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Notes({ record, obj, notes, onChange }) {
  const { user, isAdmin, toast } = useApp();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await post(`/records/${obj.key}/${record.id}/notes`, { body });
      setBody('');
      onChange();
    } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  const remove = async (n) => {
    if (!window.confirm('Delete this note?')) return;
    await del(`/notes/${n.id}`);
    onChange();
  };
  return (
    <div className="stack">
      <form className="stack tight" onSubmit={add}>
        <textarea className="textarea" placeholder="Write a note… (call summary, requirement, anything)" value={body} onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(e); }} />
        <div className="row"><span className="small muted">Ctrl/⌘ + Enter to save</span><span className="spacer" /><button className="btn primary sm" disabled={busy || !body.trim()}>Add note</button></div>
      </form>
      {notes.map((n) => (
        <div key={n.id}>
          <div className="note">{n.body}</div>
          <div className="small muted row" style={{ marginTop: 4 }}>
            <span>{n.user_name || 'Automation'} · {timeAgo(n.created_at)}</span>
            {(n.user_id === user.id || isAdmin) && <button className="btn ghost sm" onClick={() => remove(n)}>Delete</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function TaskList({ tasks, onToggle, onDelete, showRecord = false }) {
  const { objectByKey } = useApp();
  return (
    <div>
      {tasks.map((t) => {
        const due = t.done ? { label: `Done ${timeAgo(t.done_at)}`, tone: 'ok' } : dueInfo(t.due_at);
        return (
          <div key={t.id} className={`task-row ${t.done ? 'done' : ''}`}>
            <input type="checkbox" checked={!!t.done} onChange={() => onToggle(t)} aria-label={`Mark ${t.title} done`} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="task-title">{t.title}</div>
              {t.description && <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{t.description}</div>}
              <div className="small row wrap" style={{ gap: 10 }}>
                <span className={`tone-${due.tone}`}>{due.label}</span>
                {t.assignee_name && <span className="muted">👤 {t.assignee_name}</span>}
                {t.workflow_id && <span className="muted">⚡ automation</span>}
                {showRecord && t.record_id && <Link to={`/r/${t.record_object}/${t.record_id}`}>{objectByKey(t.record_object)?.icon} {t.record_title}</Link>}
              </div>
            </div>
            {onDelete && <button className="btn ghost sm" onClick={() => onDelete(t)} aria-label="Delete task">✕</button>}
          </div>
        );
      })}
    </div>
  );
}

export function NewTaskForm({ recordId, onCreated }) {
  const { users, user, toast } = useApp();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(todayStr(1));
  const [time, setTime] = useState('10:00');
  const [assignee, setAssignee] = useState(user.id);
  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await post('/tasks', { title, due_at: due ? new Date(`${due}T${time || '10:00'}`).toISOString() : null, assignee_id: Number(assignee), record_id: recordId });
      setTitle('');
      onCreated();
    } catch (err) { toast(err.message, 'error'); }
  };
  return (
    <form className="row wrap" onSubmit={submit} style={{ marginBottom: 8 }}>
      <input className="input grow" style={{ minWidth: 180 }} placeholder="New task… e.g. Call back about price" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className="input" style={{ width: 150 }} type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      <input className="input" style={{ width: 110 }} type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Due time" />
      <select className="select" style={{ width: 150 }} value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assign to">
        {users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      <button className="btn primary" disabled={!title.trim()}>Add</button>
    </form>
  );
}

function Tasks({ record, tasks, onChange }) {
  const toggle = async (t) => { await patch(`/tasks/${t.id}`, { done: !t.done }); onChange(); };
  const remove = async (t) => { if (window.confirm('Delete this task?')) { await del(`/tasks/${t.id}`); onChange(); } };
  return (
    <div>
      <NewTaskForm recordId={record.id} onCreated={onChange} />
      {tasks.length === 0 ? <div className="small muted">No tasks yet.</div> : <TaskList tasks={tasks} onToggle={toggle} onDelete={remove} />}
    </div>
  );
}
