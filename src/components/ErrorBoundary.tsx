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
      message: error?.message || 'An unexpected display issue occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Bookbound recovered from UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#11100E] px-6 text-[#ECE4D5]">
          <div className="w-full max-w-md rounded-xl border border-[#322D26] bg-[#171512] p-8 text-center">
            <p className="text-xs tracking-widest text-[#C99A3B] uppercase">
              Bookbound Recovery
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold text-[#F7F1E5]">
              The Folio Paused Briefly
            </h1>
            <p className="mt-3 text-sm text-[#B5AB99]">
              Your saved adventures and library are safe. Return to the main menu to continue smoothly.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
              }}
              className="mt-6 rounded-lg bg-[#C99A3B] px-5 py-2.5 text-sm font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
