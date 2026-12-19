import { Component, type ReactNode } from "react";

interface State {
  error: Error | null;
}

/**
 * Bila antarmuka operator error, hanya jendela ini yang terdampak.
 * Jendela output adalah webview terpisah dan tetap menampilkan slide terakhir.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h1>Terjadi kesalahan di layar operator</h1>
        <p>Layar proyektor tidak terpengaruh. Muat ulang untuk melanjutkan.</p>
        <pre>{String(this.state.error)}</pre>
        <button type="button" className="primary" onClick={() => window.location.reload()}>
          Muat ulang
        </button>
      </div>
    );
  }
}
