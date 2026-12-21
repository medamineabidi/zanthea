import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  resetKey: number;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, resetKey: 0 };
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Zanthea application error", error);
  }

  private handleReset = () => {
    this.setState((previous) => ({
      hasError: false,
      resetKey: previous.resetKey + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0a0a0a] text-[#e8e6e3] flex items-center justify-center px-6">
          <div className="max-w-md text-center">
            <h1 className="font-display text-2xl font-light tracking-[0.04em]" style={{ color: "#ab8a5d" }}>
              Something went wrong
            </h1>
            <p className="mt-4 text-sm text-[#a0a0a0]">
              The application encountered an unexpected error. Your data was not changed.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-6 px-4 py-2 text-sm border border-[#ab8a5d] text-[#ab8a5d] hover:bg-[#ab8a5d] hover:text-[#0a0a0a] transition-colors"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }

    return <div key={this.state.resetKey}>{this.props.children}</div>;
  }
}

export default ErrorBoundary;
