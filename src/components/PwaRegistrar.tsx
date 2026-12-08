'use client';

import React, { useEffect, useState } from 'react';
import {
  BeforeInstallPromptEvent,
  getDeferredInstallPrompt,
  isCapacitorNative,
  isIosDevice,
  isPwaInstalled,
  markPwaInstalled,
  setDeferredInstallPrompt,
  subscribePwaInstall,
  triggerNativeInstallPrompt,
} from '@/lib/pwa';
import { Download, Share, Smartphone, X } from 'lucide-react';

const DISMISS_KEY = 'synk_pwa_banner_dismissed_v1';

/**
 * Registers the lightweight Service Worker in web browsers (skipped inside
 * Capacitor native Android/iOS shells) and captures the install prompt event.
 */
export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isCapacitorNative()) return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore SW registration failure in private browsing / unsupported contexts
      });
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      markPwaInstalled();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  return null;
}

/**
 * Compact Install Synk card for Profile & Settings (works on Android, iOS Safari, and Desktop).
 */
export function InstallAppCard() {
  const [, setTick] = useState(0);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => subscribePwaInstall(() => setTick((t) => t + 1)), []);

  if (typeof window === 'undefined' || isPwaInstalled()) {
    return null;
  }

  const nativePrompt = getDeferredInstallPrompt();
  const isIos = isIosDevice();

  if (!nativePrompt && !isIos) {
    return null;
  }

  const handleInstallClick = async () => {
    if (nativePrompt) {
      await triggerNativeInstallPrompt();
      return;
    }
    setShowIosGuide((prev) => !prev);
  };

  return (
    <div className="p-3.5 rounded-2xl bg-[#E6F8F3]/70 border border-[#00BA88]/20 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#181A1D] text-[#00BA88] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[#111315]">Install Synk App</div>
            <div className="text-[11px] text-[#555A64]">
              Open full screen from your home screen with no browser bar
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="px-3 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1 active:scale-95 transition-transform"
        >
          <Download className="w-3 h-3" />
          <span>{isIos && !nativePrompt ? 'How to' : 'Install'}</span>
        </button>
      </div>

      {showIosGuide && (
        <div className="p-3 rounded-xl bg-white text-[11px] text-[#555A64] space-y-1.5 border border-black/[0.04]">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-[#111315]">Install on iPhone / iPad</span>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="p-0.5 text-[#A3AAB8] hover:text-[#111315]"
              aria-label="Close instructions"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#00BA88]">1.</span>
            <span>
              Tap the <Share className="w-3 h-3 inline text-[#111315] -mt-0.5" /> Share button in Safari.
            </span>
          </p>
          <p className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#00BA88]">2.</span>
            <span>Scroll down and tap &ldquo;Add to Home Screen&rdquo;, then tap Add.</span>
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Unobtrusive one-time install banner shown in mobile browsers when Synk is not yet installed.
 */
export function InstallAppBanner() {
  const [, setTick] = useState(0);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showIosSteps, setShowIosSteps] = useState(false);

  useEffect(() => subscribePwaInstall(() => setTick((t) => t + 1)), []);

  if (dismissed || typeof window === 'undefined' || isPwaInstalled()) {
    return null;
  }

  const nativePrompt = getDeferredInstallPrompt();
  const isIos = isIosDevice();
  if (!nativePrompt && !isIos) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-md w-full mx-auto px-5 pt-1 shrink-0">
      <div className="bg-white border border-black/[0.04] rounded-2xl px-3.5 py-2.5 shadow-xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[#181A1D] text-[#00BA88] flex items-center justify-center shrink-0">
              <Smartphone className="w-3.5 h-3.5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#111315] truncate">Install Synk as an app</p>
              <p className="text-[10px] text-[#7E8695] truncate">Full screen, no browser bar</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (nativePrompt) {
                  void triggerNativeInstallPrompt();
                } else {
                  setShowIosSteps((prev) => !prev);
                }
              }}
              className="px-3 py-1 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 transition-transform"
            >
              {nativePrompt ? 'Install' : 'How to'}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1 rounded-full text-[#A3AAB8] hover:text-[#111315]"
              aria-label="Dismiss install prompt"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {showIosSteps && (
          <div className="text-[11px] text-[#555A64] bg-[#F9FAFB] rounded-xl px-3 py-2 space-y-1">
            <p>
              <strong className="text-[#111315]">1.</strong> Tap the{' '}
              <Share className="w-3 h-3 inline text-[#111315] -mt-0.5" /> Share icon in Safari.
            </p>
            <p>
              <strong className="text-[#111315]">2.</strong> Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
