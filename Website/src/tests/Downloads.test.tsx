import { describe, expect, it } from 'vitest';
import { isDownloadableRelease, sanitizeDownloadUrl } from '@/pages/Downloads';

describe('sanitizeDownloadUrl', () => {
  it('accepts HTTPS download URLs only', () => {
    expect(sanitizeDownloadUrl('https://example.test/app.apk')).toBe('https://example.test/app.apk');
    expect(sanitizeDownloadUrl('http://example.test/app.apk')).toBe('');
  });

  it('rejects executable and malformed schemes', () => {
    expect(sanitizeDownloadUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeDownloadUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeDownloadUrl('file:///C:/Windows/System32/cmd.exe')).toBe('');
    expect(sanitizeDownloadUrl('//example.test/app.exe')).toBe('');
    expect(sanitizeDownloadUrl('/downloads/app.exe')).toBe('');
    expect(sanitizeDownloadUrl('https://example.test/downloads')).toBe('');
    expect(sanitizeDownloadUrl('https://user:pass@example.test/app.apk')).toBe('');
  });

  it('rejects empty and non-string values', () => {
    expect(sanitizeDownloadUrl(undefined)).toBe('');
    expect(sanitizeDownloadUrl(null)).toBe('');
    expect(sanitizeDownloadUrl(42)).toBe('');
    expect(sanitizeDownloadUrl('   ')).toBe('');
  });
});

describe('isDownloadableRelease', () => {
  const completeRelease = {
    version: '1.2.3',
    download_url: 'https://downloads.example.test/tornado.apk',
    file_size_bytes: 8_000_000,
    checksum_sha256: 'a'.repeat(64),
    published_at: '2026-12-01T10:00:00Z',
  };

  it('accepts complete published release metadata', () => {
    expect(isDownloadableRelease(completeRelease)).toBe(true);
  });

  it('rejects records without complete release metadata', () => {
    expect(isDownloadableRelease({ ...completeRelease, file_size_bytes: null })).toBe(false);
    expect(isDownloadableRelease({ ...completeRelease, checksum_sha256: 'not-a-checksum' })).toBe(false);
    expect(isDownloadableRelease({ ...completeRelease, published_at: null })).toBe(false);
    expect(isDownloadableRelease({ ...completeRelease, download_url: 'http://example.test/app.apk' })).toBe(false);
    expect(isDownloadableRelease({ ...completeRelease, download_url: 'https://example.test/downloads' })).toBe(false);
  });
});
