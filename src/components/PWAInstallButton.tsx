import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC = () => {
  const { canPromptNative, isInstalled, isIOS, install } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptNative) {
      const outcome = await install();
      if (outcome !== 'accepted') {
        return;
      }
    } else {
      setShowInstructions(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install Raja Anda Dukaan App"
        title="Install Raja Anda Dukaan App"
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 w-13 h-13 rounded-full bg-[#0E291D] text-[#F0B941] border-2 border-[#E5A93C] shadow-xl shadow-[#0E291D]/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] focus-visible:ring-offset-2"
      >
        <Download className="w-5 h-5" />
      </button>

      {showInstructions && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-heading"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FAF7F0] text-[#12231B] border border-[#E5A93C]/40 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0E291D] text-[#F0B941] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="pwa-install-heading" className="font-display text-lg font-bold text-[#0E291D]">
                    Install Raja Anda App
                  </h3>
                  <p className="text-xs text-[#4A5D53]">Order faster from your home screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#4A5D53] hover:bg-[#0E291D]/10"
                aria-label="Close instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[#243B30] list-decimal list-inside">
                <li>
                  Tap the <span className="inline-flex items-center gap-1 font-semibold text-[#0E291D]"><Share className="w-3.5 h-3.5" /> Share</span> button in your Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <span className="font-semibold text-[#0E291D]">Add to Home Screen</span>.
                </li>
                <li>
                  Tap <span className="font-semibold text-[#0E291D]">Add</span> to launch Raja Anda Dukaan like a mobile app.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-[#243B30] list-decimal list-inside">
                <li>Open your browser menu (three dots in Chrome or Edge).</li>
                <li>
                  Select <span className="font-semibold text-[#0E291D]">Install App</span> or{' '}
                  <span className="font-semibold text-[#0E291D]">Add to Home screen</span>.
                </li>
                <li>Confirm to install the Raja Anda Dukaan app icon on your device.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0E291D] text-[#FAF7F0] font-semibold text-sm hover:bg-[#163B2A] transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>You are offline — showing cached menu</span>
    </div>
  );
};
