import { useEffect, useMemo, useState } from 'react';
import { get, post } from '../lib/api.js';
import { ErrorBox, Loading } from '../components/Modal.jsx';
import { templateRequestUrl } from '../lib/project.js';

export function TemplatePicker({ templates, selected, onSelect }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const cats = useMemo(() => ['All', ...[...new Set(templates.map((t) => t.category))].sort()], [templates]);
  const blank = templates.find((t) => t.id === 'blank');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = templates.filter((t) => {
    if (cat !== 'All' && t.category !== cat) return false;
    const text = `${t.name} ${t.description} ${t.category} ${t.objects.join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <input className="input search-input" placeholder="Search templates (clinic, gym, school…)" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          {cats.map((c) => <option key={c}>{c}</option>)}
        </select>
        <span className="small muted">{list.length} templates</span>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <div className="e-ico">🧩</div>
          <h3>No template for “{q || cat}” yet</h3>
          <p className="small" style={{ maxWidth: 420, margin: '0 auto 12px' }}>
            Pick <b>Blank</b> or the closest industry, then change the fields, stages and automations in <b>Customize</b>.
            You can also ask the community to build this industry.
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            {blank && <button type="button" className="btn" onClick={() => { setQ(''); setCat('All'); onSelect(blank.id); }}>Start with Blank</button>}
            <a className="btn" href={templateRequestUrl(q)} target="_blank" rel="noreferrer noopener">Request this industry</a>
          </div>
        </div>
      ) : (
        <div className="tpl-grid">
          {list.map((t) => (
            <button type="button" key={t.id} className={`tpl ${selected === t.id ? 'sel' : ''}`} onClick={() => onSelect(t.id)}>
              <span className="ti">{t.icon}</span>
              <span className="tn">{t.name}</span>
              <span className="td">{t.description}</span>
              <span className="tm">{t.objects.join(' · ')}{t.workflowCount ? ` · ${t.workflowCount} automations` : ''}</span>
            </button>
          ))}
        </div>
      )}
      <div className="small muted">
        Don’t see your business? Start with the closest one and customize it, or{' '}
        <a href={templateRequestUrl()} target="_blank" rel="noreferrer noopener">request a new industry</a>.
      </div>
    </div>
  );
}

export default function Setup({ onDone }) {
  const [step, setStep] = useState(1);
  const [templates, setTemplates] = useState(null);
  const [form, setForm] = useState({ businessName: '', name: '', email: '', password: '', currency: 'INR', templateId: 'blank', sampleData: true });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { get('/templates').then(setTemplates).catch(setError); }, []);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const next = (e) => {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) { setError(new Error('Password must be at least 8 characters.')); return; }
    setStep(2);
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await post('/setup', form);
      window.history.replaceState(null, '', '/');
      await onDone();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="setup-wrap">
      <div className="row" style={{ gap: 12 }}>
        <div className="brand-logo" style={{ width: 40, height: 40, fontSize: 20 }}>S</div>
        <div>
          <h1>Welcome to Sahaya CRM</h1>
          <div className="muted">Free and open-source CRM for every kind of business. Set up takes 1 minute.</div>
        </div>
      </div>
      <div className="steps">
        <div className={`st ${step === 1 ? 'on' : ''}`}><span className="n">1</span> Your business</div>
        <span className="muted">—</span>
        <div className={`st ${step === 2 ? 'on' : ''}`}><span className="n">2</span> Pick your industry</div>
      </div>

      {step === 1 && (
        <form className="card" onSubmit={next} style={{ maxWidth: 560 }}>
          <div className="card-body stack">
            <ErrorBox error={error} />
            <div>
              <label className="label" htmlFor="bn">Business name</label>
              <input id="bn" className="input" value={form.businessName} onChange={(e) => set('businessName', e.target.value)} required autoFocus placeholder="e.g. Sri Sai Dental Clinic" />
            </div>
            <div className="form-grid">
              <div>
                <label className="label" htmlFor="nm">Your name</label>
                <input id="nm" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} required />
              </div>
              <div>
                <label className="label" htmlFor="cur">Currency</label>
                <select id="cur" className="select" value={form.currency} onChange={(e) => set('currency', e.target.value)}>
                  {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="em">Email (used to log in)</label>
              <input id="em" className="input" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="pw">Password</label>
              <input id="pw" className="input" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} required minLength={8} />
              <div className="help">At least 8 characters. You will be the admin.</div>
            </div>
            <div className="row"><span className="spacer" /><button className="btn primary">Next →</button></div>
          </div>
        </form>
      )}

      {step === 2 && (
        <div className="stack">
          <ErrorBox error={error} />
          <div className="notice">Pick the template closest to your business. You can rename fields, add stages and change automations later in <b>Customize</b>.</div>
          {templates ? <TemplatePicker templates={templates} selected={form.templateId} onSelect={(id) => set('templateId', id)} /> : <Loading />}
          <div className="row wrap" style={{ position: 'sticky', bottom: 0, background: 'var(--bg)', padding: '14px 0' }}>
            <button className="btn" onClick={() => setStep(1)}>← Back</button>
            <span className="spacer" />
            <label className="check"><input type="checkbox" checked={form.sampleData} onChange={(e) => set('sampleData', e.target.checked)} /> Add sample data so I can try it</label>
            <button className="btn primary" onClick={finish} disabled={busy}>{busy ? 'Setting up…' : 'Create my CRM'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
