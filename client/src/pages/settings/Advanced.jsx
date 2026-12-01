import { useState } from 'react';
import { useApp } from '../../App.jsx';
import { post } from '../../lib/api.js';
import { ErrorBox } from '../../components/Modal.jsx';
import { useSaveConfig } from './useSaveConfig.js';

export default function Advanced() {
  const { config, workspace, toast } = useApp();
  const [text, setText] = useState(() => JSON.stringify(config, null, 2));
  const [localError, setLocalError] = useState(null);
  const { save, error, saving } = useSaveConfig();

  const parse = () => {
    try { setLocalError(null); return JSON.parse(text); } catch (e) { setLocalError(new Error(`This is not valid JSON: ${e.message}`)); return null; }
  };

  const validate = async () => {
    const cfg = parse();
    if (!cfg) return;
    const r = await post('/config/validate', { config: cfg });
    if (r.errors.length) setLocalError(Object.assign(new Error('Problems found:'), { details: r.errors }));
    else toast('Looks good ✓');
  };

  const onSave = async () => {
    const cfg = parse();
    if (!cfg) return;
    const saved = await save(cfg, 'Configuration saved');
    if (saved) setText(JSON.stringify(saved, null, 2));
  };

  const download = () => {
    const slug = workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-crm';
    const tpl = { id: slug, name: workspace.name, description: 'Exported from Sahaya CRM', category: 'Other', icon: '📦', version: 1, ...JSON.parse(text) };
    const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setText(await file.text());
    toast('File loaded. Click Validate, then Save.');
  };

  return (
    <div className="stack">
      <div className="notice">
        The whole CRM setup as JSON: lists, fields, stages, automations and dashboard. Same format as the files in <code className="mono">templates/</code> (see docs/TEMPLATES.md).
        Download it to back up your setup or share it as a new template.
      </div>
      <ErrorBox error={localError || error} />
      <textarea className="textarea code-area" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label="Configuration JSON" />
      <div className="row wrap">
        <button className="btn" onClick={download}>Download as template</button>
        <label className="btn">Load from file<input type="file" accept=".json,application/json" hidden onChange={upload} /></label>
        <span className="spacer" />
        <button className="btn" onClick={() => setText(JSON.stringify(config, null, 2))}>Reset</button>
        <button className="btn" onClick={validate}>Validate</button>
        <button className="btn primary" onClick={onSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  );
}
