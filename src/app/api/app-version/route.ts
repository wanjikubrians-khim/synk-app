import { NextResponse, connection } from 'next/server';
import {
  AppVersionPayload,
  FALLBACK_LATEST_ANDROID_VERSION,
  LATEST_ANDROID_APK_URL,
  LATEST_RELEASE_PAGE_URL,
} from '@/lib/app-update';

const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/wanjikubrians-khim/synk-app/releases/latest';

const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedPayload: { data: AppVersionPayload; expiresAt: number } | null = null;

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

function getFallbackPayload(): AppVersionPayload {
  return {
    latestVersion: FALLBACK_LATEST_ANDROID_VERSION,
    downloadUrl: LATEST_ANDROID_APK_URL,
    releaseUrl: LATEST_RELEASE_PAGE_URL,
    releaseNotes: null,
  };
}

export async function GET() {
  await connection();

  const now = Date.now();
  if (cachedPayload && cachedPayload.expiresAt > now) {
    return NextResponse.json(cachedPayload.data, {
      headers: { 'Cache-Control': 'public, max-age=300' },
    });
  }

  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'synk-app-updater',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const fallback = getFallbackPayload();
      return NextResponse.json(fallback, {
        headers: { 'Cache-Control': 'public, max-age=120' },
      });
    }

    const release = (await res.json()) as GitHubReleaseResponse;
    const rawTag = (release.tag_name || '').trim().replace(/^v/i, '');
    const latestVersion = /^\d+(?:\.\d+){1,2}$/.test(rawTag)
      ? rawTag
      : FALLBACK_LATEST_ANDROID_VERSION;

    const apkAsset = (release.assets ?? []).find((asset) =>
      (asset.name || '').toLowerCase().endsWith('.apk')
    );

    const payload: AppVersionPayload = {
      latestVersion,
      downloadUrl: apkAsset?.browser_download_url || LATEST_ANDROID_APK_URL,
      releaseUrl: release.html_url || LATEST_RELEASE_PAGE_URL,
      releaseNotes: release.body ? release.body.trim().slice(0, 600) : null,
    };

    cachedPayload = { data: payload, expiresAt: now + CACHE_TTL_MS };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, max-age=300' },
    });
  } catch {
    const fallback = getFallbackPayload();
    return NextResponse.json(fallback, {
      headers: { 'Cache-Control': 'public, max-age=120' },
    });
  }
}
