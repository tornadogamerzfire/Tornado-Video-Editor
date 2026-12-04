import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBundledApkMetadata, isBundledApkMetadata } from '@/lib/bundledApk';

const validMetadata = {
  productName: 'Tornado Video Editor',
  platform: 'android',
  applicationId: 'com.tornado.videoeditor',
  versionName: '0.1.0',
  versionCode: 1,
  minSdkVersion: 24,
  targetSdkVersion: 34,
  signed: true,
  downloadUrl: 'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk',
  fileSizeBytes: 8398489,
  sha256: 'c97bd9b47ca4a176da6510725b952f7aaf09c4b3a070e22aac32ea637ad25eec',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('bundled APK metadata', () => {
  it('accepts verified release metadata and rejects incomplete or unsafe values', () => {
    expect(isBundledApkMetadata(validMetadata)).toBe(true);
    expect(isBundledApkMetadata({ ...validMetadata, signed: false })).toBe(false);
    expect(isBundledApkMetadata({ ...validMetadata, downloadUrl: 'http://example.test/app.apk' })).toBe(false);
    expect(isBundledApkMetadata({ ...validMetadata, sha256: 'invalid' })).toBe(false);
    expect(isBundledApkMetadata({ ...validMetadata, fileSizeBytes: 0 })).toBe(false);
  });

  it('loads the validated generated manifest without embedding release values in the form', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => validMetadata,
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchBundledApkMetadata()).resolves.toEqual(validMetadata);
    expect(fetchMock).toHaveBeenCalledWith('/apk/release-manifest.json', { cache: 'no-store' });
  });

  it('rejects missing and malformed manifests', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    await expect(fetchBundledApkMetadata()).rejects.toThrow(/unavailable/i);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...validMetadata, sha256: 'bad' }),
    }));
    await expect(fetchBundledApkMetadata()).rejects.toThrow(/failed validation/i);
  });
});
