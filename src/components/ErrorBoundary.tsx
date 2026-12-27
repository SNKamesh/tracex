import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

type Props = { children: React.ReactNode };
type State = { hasError: boolean; message: string };

export default class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "An unexpected rendering error occurred.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("TraceX UI ErrorBoundary caught:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        className="flex min-h-screen items-center justify-center p-6"
        style={{ background: "var(--background)", color: "var(--text)" }}
      >
        <div
          className="w-full max-w-md rounded-2xl border p-6 text-center"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <span
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl"
            style={{ background: "var(--background-soft)", color: "var(--danger)" }}
          >
            <AlertTriangle size={22} />
          </span>
          <h1 className="mt-4 text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              window.location.reload();
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
            style={{ background: "var(--primary)" }}
          >
            <RotateCcw size={14} /> Reload TraceX
          </button>
        </div>
      </div>
    );
  }
}
