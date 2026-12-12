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
        <div className="min-h-screen bg-night text-paper flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-md bg-paper p-7 text-ink letter-frame space-y-4">
            <h1 className="font-display text-3xl text-candy">Something went wrong</h1>
            <p className="text-base text-ink-soft leading-relaxed">
              We hit a snag syncing your Gift Vault. Please reload the page to try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-11 px-5 rounded-xl bg-holly text-paper font-bold cursor-pointer"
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
