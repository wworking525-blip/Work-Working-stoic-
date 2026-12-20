import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  moduleName?: string;
  onReset?: () => void;
  fullScreen?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Isolates unexpected rendering or lifecycle errors within a module so one
 * failing panel renders a clean recovery card instead of crashing the whole app.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error(
      `[STOIC ErrorBoundary:${this.props.moduleName || 'Module'}]`,
      error,
      errorInfo?.componentStack
    );
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const label = this.props.moduleName || 'This module';
    const message =
      this.state.error?.message?.trim() ||
      'An unexpected error occurred while rendering this view.';

    return (
      <div
        role="alert"
        className={
          this.props.fullScreen
            ? 'min-h-screen bg-zinc-50 flex items-center justify-center p-6'
            : 'my-6 flex items-center justify-center p-4'
        }
      >
        <div className="w-full max-w-lg rounded-2xl border border-zinc-300 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                Module Recovery
              </div>
              <h2 className="text-base font-bold text-zinc-900 mt-0.5">
                {label} encountered an issue
              </h2>
              <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                The rest of STOIC remains active. You can retry loading this panel or refresh the page.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-zinc-50 border border-zinc-200 px-3 py-2 text-[11px] font-mono text-zinc-700 break-words">
            {message}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="px-4 py-2 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry {label}</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-lg border border-zinc-300 hover:border-black bg-white text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
