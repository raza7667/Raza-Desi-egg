import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F0] text-[#12231B] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#0E291D]/15 p-6 space-y-4 text-center shadow-lg">
            <h1 className="font-display text-2xl font-bold text-[#0E291D]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#4A5D53]">
              We hit a temporary issue loading Raja Anda Dukaan. Please refresh to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 rounded-xl bg-[#0E291D] text-[#F0B941] font-semibold text-sm"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
