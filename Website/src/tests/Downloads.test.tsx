import { describe, expect, it } from 'vitest';
import { sanitizeDownloadUrl } from '@/pages/Downloads';

describe('sanitizeDownloadUrl', () => {
  it('accepts absolute http and https URLs', () => {
    expect(sanitizeDownloadUrl('https://example.test/app.exe')).toBe(
      'https://example.test/app.exe'
    );
    expect(sanitizeDownloadUrl('http://example.test/app.apk')).toBe(
      'http://example.test/app.apk'
    );
  });

  it('rejects executable and malformed schemes', () => {
    expect(sanitizeDownloadUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeDownloadUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeDownloadUrl('file:///C:/Windows/System32/cmd.exe')).toBe('');
    expect(sanitizeDownloadUrl('//example.test/app.exe')).toBe('');
    expect(sanitizeDownloadUrl('/downloads/app.exe')).toBe('');
  });

  it('rejects empty and non-string values', () => {
    expect(sanitizeDownloadUrl(undefined)).toBe('');
    expect(sanitizeDownloadUrl(null)).toBe('');
    expect(sanitizeDownloadUrl(42)).toBe('');
    expect(sanitizeDownloadUrl('   ')).toBe('');
  });
});
