'use client';

import React, { useEffect, useState } from 'react';
import {
  BeforeInstallPromptEvent,
  getDeferredInstallPrompt,
  isAndroidDevice,
  isCapacitorNative,
  isIosDevice,
  isPwaInstalled,
  markPwaInstalled,
  setDeferredInstallPrompt,
  subscribePwaInstall,
  triggerNativeInstallPrompt,
} from '@/lib/pwa';
import { LATEST_ANDROID_APK_URL } from '@/lib/app-update';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';

const SNOOZE_UNTIL_KEY = 'synk_pwa_banner_snooze_until_v2';
const SNOOZE_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

function isBannerSnoozed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(SNOOZE_UNTIL_KEY);
    if (!raw) return false;
    const until = Number.parseInt(raw, 10);
    return Number.isFinite(until) && Date.now() < until;
  } catch {
    return false;
  }
}

function snoozeBanner(): void {
  try {
    localStorage.setItem(SNOOZE_UNTIL_KEY, String(Date.now() + SNOOZE_DURATION_MS));
  } catch {
    // ignore storage errors
  }
}

function InstallInstructions({
  isIos,
  isAndroid,
  onClose,
}: {
  isIos: boolean;
  isAndroid: boolean;
  onClose?: () => void;
}) {
  return (
    <div className="p-3 rounded-xl bg-white text-[11px] text-[#555A64] space-y-2 border border-black/[0.04]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold text-[#111315]">
          {isIos
            ? 'Install on iPhone / iPad'
            : isAndroid
            ? 'Install on Android'
            : 'Install on this browser'}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 text-[#A3AAB8] hover:text-[#111315]"
            aria-label="Close instructions"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isIos ? (
        <div className="space-y-1.5">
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
      ) : isAndroid ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#00BA88]">1.</span>
            <span>
              Download the Android APK directly below, or tap the browser{' '}
              <MoreVertical className="w-3 h-3 inline text-[#111315] -mt-0.5" /> menu.
            </span>
          </p>
          <p className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#00BA88]">2.</span>
            <span>Choose &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;.</span>
          </p>
          <a
            href={LATEST_ANDROID_APK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3 rounded-full bg-[#00BA88] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Android App (.APK)</span>
          </a>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#00BA88]">1.</span>
            <span>Open your browser menu or click the install icon in the address bar.</span>
          </p>
          <p className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#00BA88]">2.</span>
            <span>Select &ldquo;Install Synk&rdquo; to launch it in its own window.</span>
          </p>
        </div>
      )}
    </div>
  );
}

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
 * Compact header button shown for web users who have not installed Synk yet,
 * so dismissing the banner never hides the option to install later.
 */
export function InstallAppHeaderButton() {
  const [, setTick] = useState(0);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => subscribePwaInstall(() => setTick((t) => t + 1)), []);

  if (typeof window === 'undefined' || isPwaInstalled() || isCapacitorNative()) {
    return null;
  }

  const nativePrompt = getDeferredInstallPrompt();
  const isIos = isIosDevice();
  const isAndroid = isAndroidDevice();

  const handleClick = async () => {
    if (nativePrompt) {
      await triggerNativeInstallPrompt();
      return;
    }
    setShowModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-10 h-10 rounded-full bg-white text-[#00BA88] shadow-card border border-black/[0.03] hover:bg-[#FAFAFB] flex items-center justify-center transition-all active:scale-95"
        title="Install Synk app"
        aria-label="Install Synk app"
      >
        <Download className="w-[18px] h-[18px] stroke-[2.2]" />
      </button>

      {showModal && (
        <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-3 sm:p-4">
          <div className="absolute inset-0" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-[28px] p-5 max-w-md w-full mx-auto shadow-2xl border border-black/[0.03] space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#181A1D] text-[#00BA88] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#111315]">Install Synk App</h3>
                  <p className="text-[11px] text-[#7E8695]">
                    Full screen access with no browser bar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8]"
                aria-label="Close install dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InstallInstructions isIos={isIos} isAndroid={isAndroid} />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Persistent Install Synk card for Profile & Settings.
 * Always visible for non-installed web users even after dismissing the top banner.
 */
export function InstallAppCard() {
  const [, setTick] = useState(0);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => subscribePwaInstall(() => setTick((t) => t + 1)), []);

  if (typeof window === 'undefined' || isPwaInstalled() || isCapacitorNative()) {
    return null;
  }

  const nativePrompt = getDeferredInstallPrompt();
  const isIos = isIosDevice();
  const isAndroid = isAndroidDevice();

  const handleInstallClick = async () => {
    if (nativePrompt) {
      await triggerNativeInstallPrompt();
      return;
    }
    setShowGuide((prev) => !prev);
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
              Open full screen from your home screen anytime
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="px-3 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1 active:scale-95 transition-transform"
        >
          <Download className="w-3 h-3" />
          <span>{nativePrompt ? 'Install' : 'How to'}</span>
        </button>
      </div>

      {isAndroid && !showGuide && (
        <a
          href={LATEST_ANDROID_APK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2 px-3 rounded-xl bg-white text-[#111315] border border-black/[0.05] text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-[#FAFAFB] active:scale-98 transition-all"
        >
          <Download className="w-3.5 h-3.5 text-[#00BA88]" />
          <span>Download Android App (.APK)</span>
        </a>
      )}

      {showGuide && (
        <InstallInstructions
          isIos={isIos}
          isAndroid={isAndroid}
          onClose={() => setShowGuide(false)}
        />
      )}
    </div>
  );
}

/**
 * Snoozeable install banner shown in web browsers when Synk is not yet installed.
 * Dismissing snoozes the banner for 3 days while keeping the top bar icon and Settings card available.
 */
export function InstallAppBanner() {
  const [, setTick] = useState(0);
  const [dismissed, setDismissed] = useState<boolean>(() => isBannerSnoozed());
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => subscribePwaInstall(() => setTick((t) => t + 1)), []);

  if (dismissed || typeof window === 'undefined' || isPwaInstalled() || isCapacitorNative()) {
    return null;
  }

  const nativePrompt = getDeferredInstallPrompt();
  const isIos = isIosDevice();
  const isAndroid = isAndroidDevice();
  if (!nativePrompt && !isIos && !isAndroid) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    snoozeBanner();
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
                  setShowSteps((prev) => !prev);
                }
              }}
              className="px-3 py-1 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 transition-transform"
            >
              {nativePrompt ? 'Install' : 'Get App'}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1 rounded-full text-[#A3AAB8] hover:text-[#111315]"
              aria-label="Snooze install prompt"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {showSteps && (
          <InstallInstructions isIos={isIos} isAndroid={isAndroid} />
        )}
      </div>
    </div>
  );
}
