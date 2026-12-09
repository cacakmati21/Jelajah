import React, {useState} from 'react';
import {Download, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4 text-emerald-800" aria-hidden="true" />
        Pasang Aplikasi Offline
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4 text-emerald-800" aria-hidden="true" />
          Pasang di iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/50 p-0 sm:p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-t-2xl sm:rounded-2xl border border-neutral-200 bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
              <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-300" />
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-base font-bold text-neutral-950">
                  Pasang JelajahNusa di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                  aria-label="Tutup panduan pasang"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm text-neutral-600 list-decimal pl-5 leading-relaxed">
                <li>
                  Ketuk tombol <strong className="text-neutral-950">Bagikan (Share)</strong> di bilah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong className="text-neutral-950">Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Buka dari layar utama untuk akses peta tersimpan di area terpencil tanpa internet.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-neutral-950 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
