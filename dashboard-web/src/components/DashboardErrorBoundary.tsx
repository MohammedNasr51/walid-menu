import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  resetKey: string;
  children: ReactNode;
};

type State = {
  hasError: boolean;
};

export class DashboardErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Handled gracefully by fallback UI below.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page-error" role="alert">
          <b>تعذر عرض هذه الصفحة حاليًا</b>
          <p>ربما تم تحديث التطبيق أو انتهت الجلسة. أعد تحميل الصفحة للمتابعة.</p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
          >
            إعادة تحميل الصفحة
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
