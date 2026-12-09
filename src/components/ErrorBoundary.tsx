import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallbackTitle?: string },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; fallbackTitle?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected error while rendering Workspace module.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info.componentStack);
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed?.error) {
          friendly = `${parsed.error} (${parsed.operationType || 'read'} on ${parsed.path || 'Firestore'})`;
        }
      } catch {
        // non-JSON message
      }

      return (
        <div
          role="alert"
          className="rounded-lg border border-red-500/40 bg-red-500/10 p-5 space-y-3 text-xs text-red-700 dark:text-red-300"
        >
          <div className="flex items-center gap-2 font-display font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{this.props.fallbackTitle || 'Workspace & Firestore Error'}</span>
          </div>
          <p className="font-mono break-all">{friendly}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-red-500/40 font-semibold hover:bg-red-500/10"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
