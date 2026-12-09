'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AppVersionPayload,
  FALLBACK_LATEST_ANDROID_VERSION,
  LATEST_ANDROID_APK_URL,
  isAndroidUpdateAvailable,
  parseInstalledAndroidVersion,
} from '@/lib/app-update';
import { isAndroidDevice, isCapacitorNative } from '@/lib/pwa';
import { ArrowDownToLine, CheckCircle2, Download, RefreshCw, Smartphone, X } from 'lucide-react';

const UPDATE_SNOOZE_KEY = 'synk_android_update_snooze_until_v1';
const UPDATE_SNOOZE_MS = 12 * 60 * 60 * 1000; // 12 hours

interface SharedUpdateState {
  isNativeAndroid: boolean;
  installedVersion: string | null;
  latestVersion: string | null;
  downloadUrl: string;
  releaseUrl: string | null;
  releaseNotes: string | null;
  updateAvailable: boolean;
  isChecking: boolean;
}

const listeners = new Set<() => void>();
let sharedState: SharedUpdateState = {
  isNativeAndroid: false,
  installedVersion: null,
  latestVersion: null,
  downloadUrl: LATEST_ANDROID_APK_URL,
  releaseUrl: null,
  releaseNotes: null,
  updateAvailable: false,
  isChecking: false,
};
let initialized = false;
let inFlightCheck: Promise<void> | null = null;

function notify() {
  listeners.forEach((fn) => fn());
}

function detectEnvironment(): { isNativeAndroid: boolean; installedVersion: string | null } {
  if (typeof window === 'undefined') {
    return { isNativeAndroid: false, installedVersion: null };
  }
  const ua = window.navigator.userAgent || '';
  const installedVersion = parseInstalledAndroidVersion(ua);
  const isNativeAndroid = (isCapacitorNative() && isAndroidDevice()) || Boolean(installedVersion);
  return { isNativeAndroid, installedVersion };
}

async function runVersionCheck(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const { isNativeAndroid, installedVersion } = detectEnvironment();

  if (!isNativeAndroid) {
    sharedState = {
      ...sharedState,
      isNativeAndroid: false,
      installedVersion: null,
      updateAvailable: false,
      isChecking: false,
    };
    notify();
    return;
  }

  if (inFlightCheck && !force) {
    return inFlightCheck;
  }

  sharedState = {
    ...sharedState,
    isNativeAndroid,
    installedVersion,
    isChecking: true,
  };
  notify();

  inFlightCheck = (async () => {
    try {
      const res = await fetch('/api/app-version', { cache: 'no-store' });
      if (!res.ok) throw new Error('Version check failed');
      const payload = (await res.json()) as AppVersionPayload;
      const latestVersion = payload.latestVersion || FALLBACK_LATEST_ANDROID_VERSION;
      sharedState = {
        isNativeAndroid,
        installedVersion,
        latestVersion,
        downloadUrl: payload.downloadUrl || LATEST_ANDROID_APK_URL,
        releaseUrl: payload.releaseUrl || null,
        releaseNotes: payload.releaseNotes || null,
        updateAvailable: isAndroidUpdateAvailable({
          isNativeAndroid,
          installedVersion,
          latestVersion,
        }),
        isChecking: false,
      };
    } catch {
      sharedState = {
        ...sharedState,
        isNativeAndroid,
        installedVersion,
        latestVersion: sharedState.latestVersion || FALLBACK_LATEST_ANDROID_VERSION,
        downloadUrl: sharedState.downloadUrl || LATEST_ANDROID_APK_URL,
        updateAvailable: isAndroidUpdateAvailable({
          isNativeAndroid,
          installedVersion,
          latestVersion: sharedState.latestVersion || FALLBACK_LATEST_ANDROID_VERSION,
        }),
        isChecking: false,
      };
    } finally {
      inFlightCheck = null;
      notify();
    }
  })();

  return inFlightCheck;
}

export function useAppUpdateStatus() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);

    if (!initialized) {
      initialized = true;
      void runVersionCheck(false);
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runVersionCheck(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      listeners.delete(listener);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const checkNow = useCallback(() => {
    void runVersionCheck(true);
  }, []);

  return {
    ...sharedState,
    checkNow,
  };
}

function isUpdateBannerSnoozed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(UPDATE_SNOOZE_KEY);
    if (!raw) return false;
    const until = Number.parseInt(raw, 10);
    return Number.isFinite(until) && Date.now() < until;
  } catch {
    return false;
  }
}

function snoozeUpdateBanner(): void {
  try {
    localStorage.setItem(UPDATE_SNOOZE_KEY, String(Date.now() + UPDATE_SNOOZE_MS));
  } catch {
    // ignore storage errors
  }
}

/**
 * Top-bar update icon button shown inside installed Android APKs when a newer
 * release is ready. Opens a clean 1-tap download sheet.
 */
export function AppUpdateHeaderButton() {
  const { updateAvailable, installedVersion, latestVersion, downloadUrl } = useAppUpdateStatus();
  const [showModal, setShowModal] = useState(false);

  if (!updateAvailable || !latestVersion) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="relative w-10 h-10 rounded-full bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/25 shadow-card hover:bg-[#d6f6e1] flex items-center justify-center transition-all active:scale-95"
        title={`Update available (v${latestVersion})`}
        aria-label={`Update Synk app to version ${latestVersion}`}
      >
        <ArrowDownToLine className="w-[18px] h-[18px] stroke-[2.3]" />
        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#00BA88] ring-2 ring-[#F4F6F8]" />
      </button>

      {showModal && (
        <div className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-3 sm:p-4">
          <div className="absolute inset-0" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-[28px] p-5 max-w-md w-full mx-auto shadow-2xl border border-black/[0.03] space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#181A1D] text-[#00BA88] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#111315]">
                    Synk Update Available
                  </h3>
                  <p className="text-[11px] text-[#7E8695]">
                    {installedVersion ? `Installed v${installedVersion}` : 'Older Android version'} to{' '}
                    <span className="font-bold text-[#00BA88]">v{latestVersion}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8]"
                aria-label="Close update dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] text-xs text-[#555A64] space-y-1.5 leading-relaxed">
              <p className="font-bold text-[#111315]">Quick 1-tap update</p>
              <p>
                Tap Download Update below, then open the downloaded APK to install over your
                current app. Your spaces, chats, and plans stay safely synced.
              </p>
            </div>

            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-4 rounded-full bg-[#00BA88] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-md active:scale-98 transition-transform"
            >
              <Download className="w-4 h-4 stroke-[2.3]" />
              <span>Download Synk v{latestVersion}</span>
            </a>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Slim top banner shown inside installed Android APKs when an update is available.
 * Dismissing snoozes for 12 hours while keeping the top-bar icon and Settings card ready.
 */
export function AppUpdateBanner() {
  const { updateAvailable, latestVersion, downloadUrl } = useAppUpdateStatus();
  const [dismissed, setDismissed] = useState<boolean>(() => isUpdateBannerSnoozed());

  if (dismissed || !updateAvailable || !latestVersion) {
    return null;
  }

  return (
    <div className="max-w-md w-full mx-auto px-5 pt-1 shrink-0">
      <div className="bg-[#181A1D] text-white rounded-2xl px-3.5 py-2.5 shadow-sm flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#00BA88]/20 text-[#00BA88] flex items-center justify-center shrink-0">
            <ArrowDownToLine className="w-3.5 h-3.5 stroke-[2.4]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold truncate">Update ready (v{latestVersion})</p>
            <p className="text-[10px] text-white/70 truncate">Tap to download latest Android app</p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 transition-transform"
          >
            Update
          </a>
          <button
            type="button"
            onClick={() => {
              setDismissed(true);
              snoozeUpdateBanner();
            }}
            className="p-1 rounded-full text-white/60 hover:text-white"
            aria-label="Snooze update banner"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Profile & Settings card for installed Android APK users showing installed version
 * and a 1-tap update button whenever a new release is available.
 */
export function AppVersionCard() {
  const {
    isNativeAndroid,
    installedVersion,
    latestVersion,
    downloadUrl,
    updateAvailable,
    isChecking,
    checkNow,
  } = useAppUpdateStatus();

  if (!isNativeAndroid) {
    return null;
  }

  return (
    <div
      className={`p-3.5 rounded-2xl border space-y-2.5 ${
        updateAvailable
          ? 'bg-[#E6F8F3]/80 border-[#00BA88]/25'
          : 'bg-[#F9FAFB] border-[#EAECEF]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold text-[#7E8695] uppercase">Android App Version</div>
          <div className="text-xs font-extrabold text-[#111315] mt-0.5 flex items-center gap-1.5">
            <span>{installedVersion ? `Version ${installedVersion}` : 'Older Android version'}</span>
            {!updateAvailable && latestVersion && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#00BA88] bg-[#E6F8F3] px-2 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" />
                Up to date
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={checkNow}
          disabled={isChecking}
          className="px-2.5 py-1.5 rounded-full bg-white text-[#555A64] border border-black/[0.05] text-[11px] font-bold inline-flex items-center gap-1 active:scale-95 transition-transform disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${isChecking ? 'animate-spin' : ''}`} />
          <span>{isChecking ? 'Checking' : 'Check'}</span>
        </button>
      </div>

      {updateAvailable && latestVersion && (
        <a
          href={downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2.5 px-3 rounded-full bg-[#00BA88] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-transform"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download Update (v{latestVersion})</span>
        </a>
      )}
    </div>
  );
}
