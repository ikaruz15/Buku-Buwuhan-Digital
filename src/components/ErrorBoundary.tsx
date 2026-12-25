import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi gangguan tak terduga.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI Error:', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] px-4 py-12">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl p-6 text-center space-y-4">
          <h1 className="text-lg font-semibold text-stone-900">Terjadi Kendala Aplikasi</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Halaman mengalami gangguan saat memuat data. Silakan muat ulang untuk melanjutkan pencatatan.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full min-h-[44px] px-4 py-2.5 bg-emerald-900 hover:bg-emerald-950 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }
}
