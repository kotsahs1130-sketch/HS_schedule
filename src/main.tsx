import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto my-12 max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900">
          <h2 className="text-base font-bold">화면 표시 중 오류가 발생했습니다</h2>
          <p className="mt-1 text-xs text-red-700">
            저장된 데이터 충돌일 수 있습니다. 아래 버튼으로 초기화하거나 새로고침해 주세요.
          </p>
          <pre className="mt-3 overflow-auto rounded-lg bg-white p-3 text-xs text-slate-700">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem('hwaseong_timetable_workspace_v1');
              } catch {
                // ignore
              }
              window.location.reload();
            }}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            데이터 초기화 후 다시 불러오기
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  rootEl.setAttribute('data-mounted', 'true');
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
