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
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error) readable = parsed.error;
    } catch {
      // plain error string
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] text-[#1C1A17] flex items-center justify-center px-6">
          <div className="max-w-md w-full bg-white border border-black/10 p-8 text-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[#8E6F36] mb-3">
              Vrindart Sanctuary
            </p>
            <h1 className="font-serif text-2xl font-medium mb-3">
              We paused to protect your session
            </h1>
            <p className="text-sm text-[#5C574F] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              Return to Gallery
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
