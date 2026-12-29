import { Component, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./style.css";

class PanelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Panel rendering failed", error, info.componentStack); }
  render() {
    if (this.state.failed) return <main className="app-error" dir="rtl"><h1>نمایش پنل با مشکل روبه‌رو شد</h1><p>برای دریافت دوباره اطلاعات، صفحه را بارگذاری کنید.</p><button onClick={() => location.reload()}>بارگذاری مجدد</button></main>;
    return this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(<PanelBoundary><App /></PanelBoundary>);
