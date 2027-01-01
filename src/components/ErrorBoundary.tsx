"use client";

import React from "react";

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
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Unexpected rendering error.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-lg rounded-lg border border-[#EF4444]/40 bg-[#18181B] p-6 text-[#F4F4F5]">
          <h2 className="font-display text-lg font-semibold text-[#FCA5A5]">
            Studio encountered an unexpected error
          </h2>
          <p className="mt-2 text-sm text-[#A1A1AA]">{this.state.message}</p>
          <button
            type="button"
            className="rf-btn rf-btn-primary mt-4"
            onClick={() => window.location.reload()}
          >
            Reload Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
