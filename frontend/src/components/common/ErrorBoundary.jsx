import { Component } from 'react';
import i18n from '../../translations/i18n';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex items-center justify-center px-6">
          <div className="max-w-md w-full rounded-[var(--radius-panel)] bg-surface border border-border p-8 text-center shadow-card">
            <h1 className="font-display text-3xl font-semibold mb-3">
              {i18n.t('errors.unexpectedTitle')}
            </h1>
            <p className="text-sm text-ink-muted mb-6">{i18n.t('errors.unexpectedBody')}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-[var(--radius-control)] px-6 py-2.5 bg-navy text-white text-sm font-medium hover:bg-navy-hover transition-colors cursor-pointer"
            >
              {i18n.t('errors.reload')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
