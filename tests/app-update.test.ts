import { describe, expect, it } from 'vitest';
import {
  compareSemver,
  isAndroidUpdateAvailable,
  parseInstalledAndroidVersion,
} from '@/lib/app-update';

describe('app-update helpers', () => {
  it('extracts version from SynkAndroid User-Agent tag', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 11; Pixel 4) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36 SynkAndroid/1.0.3';
    expect(parseInstalledAndroidVersion(ua)).toBe('1.0.3');
    expect(parseInstalledAndroidVersion('SynkAndroid/v2.4.10')).toBe('2.4.10');
  });

  it('returns null for regular browsers or legacy APKs', () => {
    const chromeUa =
      'Mozilla/5.0 (Linux; Android 11; Pixel 4) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36';
    expect(parseInstalledAndroidVersion(chromeUa)).toBeNull();
    expect(parseInstalledAndroidVersion('')).toBeNull();
  });

  it('compares dotted versions numerically', () => {
    expect(compareSemver('1.0.2', '1.0.3')).toBe(-1);
    expect(compareSemver('1.0.3', '1.0.3')).toBe(0);
    expect(compareSemver('1.0.10', '1.0.3')).toBe(1);
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1);
  });

  it('prompts legacy untagged APKs and older versions only on native Android', () => {
    // Legacy v1.0.1 / v1.0.2 native APK without UA version tag should prompt to update
    expect(
      isAndroidUpdateAvailable({
        isNativeAndroid: true,
        installedVersion: null,
        latestVersion: '1.0.3',
      })
    ).toBe(true);

    // Older tagged APK should prompt
    expect(
      isAndroidUpdateAvailable({
        isNativeAndroid: true,
        installedVersion: '1.0.3',
        latestVersion: '1.0.4',
      })
    ).toBe(true);

    // Up-to-date APK should not prompt
    expect(
      isAndroidUpdateAvailable({
        isNativeAndroid: true,
        installedVersion: '1.0.3',
        latestVersion: '1.0.3',
      })
    ).toBe(false);

    // Regular web browser should never trigger native APK update prompt
    expect(
      isAndroidUpdateAvailable({
        isNativeAndroid: false,
        installedVersion: null,
        latestVersion: '1.0.3',
      })
    ).toBe(false);
  });
});
