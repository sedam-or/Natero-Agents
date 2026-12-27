import React from 'react';

/** Without this, one faulty view leaves the whole window blank while the agents keep running. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Natero] The window could not draw this view', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="crash-view" role="alert">
        <h1>This view stopped working</h1>
        <p>Your agents keep running and your project is saved. Reload the window to continue.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload window
        </button>
        <details>
          <summary>Technical details</summary>
          <pre>{String(this.state.error.stack || this.state.error.message)}</pre>
        </details>
      </main>
    );
  }
}
