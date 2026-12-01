import { useApp } from '../../App.jsx';
import { Link } from '../../lib/router.jsx';
import { Empty } from '../../components/Modal.jsx';
import General from './General.jsx';
import Account from './Account.jsx';
import Customize from './Customize.jsx';
import Workflows from './Workflows.jsx';
import DashboardSettings from './DashboardSettings.jsx';
import Templates from './Templates.jsx';
import Team from './Team.jsx';
import ApiTokens from './ApiTokens.jsx';
import Logs from './Logs.jsx';
import Advanced from './Advanced.jsx';

const TABS = [
  { key: 'general', label: 'Business', admin: true, C: General },
  { key: 'customize', label: 'Customize fields', admin: true, C: Customize },
  { key: 'workflows', label: 'Automations', admin: true, C: Workflows },
  { key: 'dashboard', label: 'Home dashboard', admin: true, C: DashboardSettings },
  { key: 'templates', label: 'Templates', admin: true, C: Templates },
  { key: 'team', label: 'Team', admin: true, C: Team },
  { key: 'api', label: 'API & integrations', admin: true, C: ApiTokens },
  { key: 'logs', label: 'Automation log', admin: true, C: Logs },
  { key: 'advanced', label: 'Advanced (JSON)', admin: true, C: Advanced },
  { key: 'account', label: 'My account', admin: false, C: Account },
];

export default function Settings({ tab }) {
  const { isAdmin } = useApp();
  const tabs = TABS.filter((t) => isAdmin || !t.admin);
  const current = tabs.find((t) => t.key === tab);
  return (
    <div>
      <div className="page-head"><span style={{ fontSize: 26 }}>⚙️</span><h1>Settings</h1></div>
      <div className="settings">
        <nav className="settings-nav" aria-label="Settings sections">
          {tabs.map((t) => <Link key={t.key} to={`/settings/${t.key}`} className={t.key === tab ? 'active' : ''}>{t.label}</Link>)}
        </nav>
        <div style={{ minWidth: 0 }}>
          {current ? <current.C /> : <Empty icon="🔒" title="Only admins can open this page" />}
        </div>
      </div>
    </div>
  );
}
