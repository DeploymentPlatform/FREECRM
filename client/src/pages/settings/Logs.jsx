import { useEffect, useState } from 'react';
import { useApp } from '../../App.jsx';
import { get } from '../../lib/api.js';
import { Link } from '../../lib/router.jsx';
import { timeAgo } from '../../lib/format.js';
import { Empty, ErrorBox, Loading } from '../../components/Modal.jsx';

const STATUS = { success: 'c-green', failed: 'c-red', running: 'c-yellow', sent: 'c-green', not_sent: 'c-yellow', queued: 'c-blue' };

export default function Logs() {
  const { objectByKey } = useApp();
  const [runs, setRuns] = useState(null);
  const [mails, setMails] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    get('/logs/workflows').then(setRuns).catch(setError);
    get('/logs/outbox').then(setMails).catch(setError);
  }, []);

  return (
    <div className="stack">
      <ErrorBox error={error} />
      <div className="card">
        <div className="card-head"><h2 className="grow">Automation runs</h2><span className="small muted">Last 300</span></div>
        {!runs ? <Loading /> : runs.length === 0 ? <Empty icon="⚡" title="No automation has run yet" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>When</th><th>Automation</th><th>Record</th><th>Status</th><th>Result</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="small muted nowrap">{timeAgo(r.created_at)}</td>
                    <td>{r.workflow_name}</td>
                    <td>{r.record_id && r.record_object ? <Link to={`/r/${r.record_object}/${r.record_id}`}>{objectByKey(r.record_object)?.icon} {r.record_title}</Link> : '—'}</td>
                    <td><span className={`pill ${STATUS[r.status] || ''}`}>{r.status}</span></td>
                    <td className="small" title={r.message}>{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="card">
        <div className="card-head"><h2 className="grow">Emails</h2></div>
        {!mails ? <Loading /> : mails.length === 0 ? <Empty icon="✉️" title="No emails yet" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
              <tbody>
                {mails.map((m) => (
                  <tr key={m.id}>
                    <td className="small muted nowrap">{timeAgo(m.created_at)}</td>
                    <td>{m.to_address}</td>
                    <td title={m.body}>{m.subject}</td>
                    <td><span className={`pill ${STATUS[m.status] || ''}`} title={m.error || ''}>{m.status.replace('_', ' ')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="card-body small muted">Emails show "not sent" until you add SMTP settings (SMTP_URL) on the server. See README.</div>
      </div>
    </div>
  );
}
