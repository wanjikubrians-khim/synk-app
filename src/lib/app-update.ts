export const LATEST_ANDROID_APK_URL =
  'https://github.com/wanjikubrians-khim/synk-app/releases/latest/download/Synk-Android.apk';

export const LATEST_RELEASE_PAGE_URL =
  'https://github.com/wanjikubrians-khim/synk-app/releases/latest';

export const FALLBACK_LATEST_ANDROID_VERSION = '1.0.3';

export interface AppVersionPayload {
  latestVersion: string;
  downloadUrl: string;
  releaseUrl: string;
  releaseNotes?: string | null;
}

/**
 * Extracts the installed Synk Android APK version from the WebView User-Agent
 * (e.g. "... SynkAndroid/1.0.3" -> "1.0.3"). Returns null for browsers or
 * earlier APKs (v1.0.1 / v1.0.2) that did not append the version tag.
 */
export function parseInstalledAndroidVersion(userAgent: string): string | null {
  if (!userAgent) return null;
  const match = userAgent.match(/SynkAndroid\/v?(\d+(?:\.\d+){1,2})/i);
  return match?.[1] ?? null;
}

/**
 * Strips leading "v" and compares dotted numeric versions (e.g. "1.0.2" vs "1.0.3").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (raw: string) =>
    raw
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });

  const partsA = parse(a);
  const partsB = parse(b);
  const maxLen = Math.max(partsA.length, partsB.length, 3);

  for (let i = 0; i < maxLen; i += 1) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/**
 * Determines whether an installed Android APK should prompt the user to update.
 * Earlier native Android builds (v1.0.1 / v1.0.2) did not tag their User-Agent,
 * so `isNativeAndroid && !installedVersion` is treated as needing an update.
 */
export function isAndroidUpdateAvailable(params: {
  isNativeAndroid: boolean;
  installedVersion: string | null;
  latestVersion: string | null;
}): boolean {
  const { isNativeAndroid, installedVersion, latestVersion } = params;
  if (!isNativeAndroid || !latestVersion) return false;
  if (!installedVersion) return true;
  return compareSemver(installedVersion, latestVersion) < 0;
}
