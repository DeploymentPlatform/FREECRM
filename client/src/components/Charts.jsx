import { useApp } from '../App.jsx';
import { money, number } from '../lib/format.js';

/** Horizontal bar chart. series: [{label, count, value?, color?}] */
export function Bars({ series, showValue = false, fieldType }) {
  const { workspace } = useApp();
  const max = Math.max(1, ...series.map((s) => (showValue ? s.value || 0 : s.count)));
  if (!series.length) return <div className="small muted">No data yet</div>;
  return (
    <div className="bars">
      {series.map((s) => {
        const v = showValue ? s.value || 0 : s.count;
        return (
          <div className="bar-row" key={s.key || s.label}>
            <span className="bl" title={s.label}>{s.label}</span>
            <div className="bar-track"><div className={`bar-fill ${s.color ? `c-${s.color}` : ''}`} style={{ width: `${(v / max) * 100}%` }} /></div>
            <span className="bv">
              {showValue ? (fieldType === 'currency' ? money(v, workspace.currency, { compact: true }) : number(v, { compact: true })) : v}
              {showValue && <span className="muted small" style={{ fontWeight: 400 }}> · {s.count}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
