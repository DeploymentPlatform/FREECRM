import { Component } from 'react';

/** Shows a friendly message instead of a blank screen when a page crashes. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="empty">
        <div className="e-ico">🛠️</div>
        <h3>This page could not be shown</h3>
        <p className="small" style={{ maxWidth: 460, margin: '0 auto 10px' }}>
          Some data or a setting is not in the shape this page expects. Try another page, or check the setup in{' '}
          <a href="/settings/advanced">Settings → Advanced</a>. If it keeps happening, please report it with the message below.
        </p>
        <p className="small mono muted" style={{ overflowWrap: 'anywhere' }}>{String(error?.message || error)}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
