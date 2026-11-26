import { Component, type ErrorInfo, type ReactNode } from 'react';
import { getT } from '../i18n';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const t = getT();
      return (
        <div
          style={{
            padding: '60px 24px',
            textAlign: 'center',
            color: 'var(--text, #fff)',
            maxWidth: 480,
            margin: '0 auto',
            fontFamily: 'inherit',
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 16 }}>⚠️</div>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            {t.errorTitle}
          </h2>
          <p style={{ color: 'var(--text-2, rgba(255,255,255,0.6))', fontSize: 14, marginBottom: 20 }}>
            {this.state.error?.message || t.errorMessage}
          </p>
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
            style={{
              padding: '10px 22px',
              borderRadius: 20,
              background: 'var(--accent, #fa2d48)',
              color: '#fff',
              border: 0,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.reloadApp}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
