import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || '알 수 없는 화면 오류가 발생했습니다.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // 실연동 시 내부 감사/모니터링 수집 엔드포인트로 전송 (민감정보 제외)
    console.error('[ErrorBoundary]', error.name, error.message, errorInfo.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#F5F6F9] p-6 text-center text-[#111827]">
          <div className="max-w-md rounded-lg border border-[#DCE2EC] bg-white p-6 shadow-sm">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-[#111827]">
              화면을 표시하는 중 문제가 발생했습니다
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
              일시적인 렌더링 오류이거나 데이터 형식 불일치일 수 있습니다. 계속 발생하면 관리자에게
              문의해 주세요.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex items-center gap-1.5 rounded bg-[#062864] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0b3a8d]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              화면 새로고침
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
