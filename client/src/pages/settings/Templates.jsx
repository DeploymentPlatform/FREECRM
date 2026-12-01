import { useEffect, useState } from 'react';
import { useApp } from '../../App.jsx';
import { get, post } from '../../lib/api.js';
import { ErrorBox, Loading } from '../../components/Modal.jsx';
import { TemplatePicker } from '../Setup.jsx';
import { templateRequestUrl } from '../../lib/project.js';

export default function Templates() {
  const { workspace, setConfig, toast } = useApp();
  const [templates, setTemplates] = useState(null);
  const [selected, setSelected] = useState(workspace.templateId);
  const [sample, setSample] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { get('/templates').then(setTemplates).catch(setError); }, []);

  const apply = async () => {
    const t = templates.find((x) => x.id === selected);
    if (!window.confirm(`Switch to "${t.name}"?\n\nYour lists, fields, automations and dashboard will be replaced by this template. Your existing records are kept, but fields that are not in the new template will be hidden.`)) return;
    setBusy(true);
    setError(null);
    try {
      const r = await post('/config/apply-template', { templateId: selected, sampleData: sample });
      setConfig(r.config, r.workspace);
      toast(`Switched to ${t.name}`);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  return (
    <div className="stack">
      <div className="notice">
        Each template is a ready-made CRM for one industry. Switching is useful when you start, or to see ideas.
        Want a new industry? <a href={templateRequestUrl()} target="_blank" rel="noreferrer noopener">Request it</a>, or build one yourself
        with the guide in <code className="mono">docs/TEMPLATES.md</code>.
      </div>
      <ErrorBox error={error} />
      {!templates ? <Loading /> : <TemplatePicker templates={templates} selected={selected} onSelect={setSelected} />}
      <div className="row wrap" style={{ position: 'sticky', bottom: 0, background: 'var(--bg)', padding: '12px 0', borderTop: '1px solid var(--border)' }}>
        <span className="small muted">Current: <b>{workspace.templateId}</b></span>
        <span className="spacer" />
        <label className="check"><input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} /> Also add sample records</label>
        <button className="btn primary" disabled={busy || !selected || selected === workspace.templateId} onClick={apply}>{busy ? 'Switching…' : 'Use this template'}</button>
      </div>
    </div>
  );
}
