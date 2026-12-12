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
        <div className="min-h-screen bg-[#FAF8F5] text-[#16302B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6DFD5] rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold text-[#A61C24]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#4A5D57] leading-relaxed">
              We hit a snag syncing your Gift Vault. Please reload the page to try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#16302B] text-white text-sm font-medium cursor-pointer"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
