import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kendala saat memuat halaman.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-neutral-50 p-6">
          <div className="max-w-md w-full rounded-2xl border border-neutral-200 bg-white p-6 text-center space-y-3">
            <h1 className="font-display text-lg font-bold text-neutral-950">
              Terjadi Gangguan Sementara
            </h1>
            <p className="text-sm text-neutral-600">
              Mohon muat ulang halaman untuk melanjutkan penggunaan aplikasi.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-950 cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
