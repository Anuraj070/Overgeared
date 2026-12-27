import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error): State {
    return { hasError: true, message: err?.message || 'Unexpected rendering or numerical error.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[BowlingLab V19 ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0b1018',
            color: '#f1f5f9',
            padding: 24,
          }}
        >
          <div
            style={{
              maxWidth: 540,
              background: '#17212d',
              border: '1px solid #f87171',
              borderRadius: 8,
              padding: 20,
            }}
          >
            <h2 style={{ margin: '0 0 8px', color: '#f87171', fontSize: 18 }}>
              BowlingLab V19 — Workbench Recovery
            </h2>
            <p style={{ margin: '0 0 14px', color: '#a8b5c5', fontSize: 13.5 }}>
              An unhandled runtime error occurred: <code className="mono">{this.state.message}</code>
            </p>
            <button
              className="v19-btn v19-btn-primary"
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              Reset View State
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
