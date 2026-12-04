import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminReleases from '@/admin/AdminReleases';
import { fetchReleases, publishRelease, updateRelease } from '@/admin/adminApi';
import { fetchBundledApkMetadata } from '@/lib/bundledApk';

vi.mock('@/admin/adminApi', () => ({
  fetchReleases: vi.fn(),
  publishRelease: vi.fn(),
  updateRelease: vi.fn(),
}));
vi.mock('@/lib/bundledApk', () => ({ fetchBundledApkMetadata: vi.fn() }));

const mockedFetchReleases = vi.mocked(fetchReleases);
const mockedPublishRelease = vi.mocked(publishRelease);
const mockedUpdateRelease = vi.mocked(updateRelease);
const mockedFetchBundledMetadata = vi.mocked(fetchBundledApkMetadata);

describe('AdminReleases', () => {
  beforeEach(() => {
    mockedFetchReleases.mockReset();
    mockedPublishRelease.mockReset();
    mockedUpdateRelease.mockReset();
    mockedFetchBundledMetadata.mockReset();
  });

  it('prevents publishing an incomplete release record', async () => {
    const user = userEvent.setup();
    mockedFetchReleases.mockResolvedValue({
      data: [{
        id: 'release-1',
        platform: 'android',
        version: '0.1.0',
        status: 'draft',
        download_url: null,
        file_size_bytes: null,
        checksum_sha256: null,
        min_supported_version: null,
        published_at: null,
      }],
      error: null,
    });

    render(<AdminReleases />);
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeDisabled();

    await user.selectOptions(screen.getByLabelText('Status'), 'published');
    await user.type(screen.getByLabelText('Version'), '0.2.0');
    await user.click(screen.getByRole('button', { name: 'Add release' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/requires a direct HTTPS \.apk URL/i);
    expect(mockedPublishRelease).not.toHaveBeenCalled();
  });

  it('allows an administrator to edit the existing supported release metadata', async () => {
    const user = userEvent.setup();
    mockedFetchReleases.mockResolvedValue({
      data: [{
        id: 'release-1',
        platform: 'android',
        version: '0.1.0',
        status: 'draft',
        release_notes: 'Initial notes',
        download_url: 'https://example.test/app.apk',
        file_size_bytes: 8398489,
        checksum_sha256: 'c'.repeat(64),
        min_supported_version: null,
        published_at: null,
      }],
      error: null,
    });
    mockedUpdateRelease.mockResolvedValue({});

    render(<AdminReleases />);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.clear(screen.getByLabelText('Release notes (optional)'));
    await user.type(screen.getByLabelText('Release notes (optional)'), 'Verified release notes');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(mockedUpdateRelease).toHaveBeenCalledWith('release-1', expect.objectContaining({
      platform: 'android',
      version: '0.1.0',
      release_notes: 'Verified release notes',
      download_url: 'https://example.test/app.apk',
      file_size_bytes: 8398489,
      checksum_sha256: 'c'.repeat(64),
    }));
  });

  it('creates a publish-ready release with the verified APK metadata after explicit confirmation', async () => {
    const user = userEvent.setup();
    mockedFetchReleases.mockResolvedValue({ data: [], error: null });
    mockedPublishRelease.mockResolvedValue({});

    render(<AdminReleases />);
    await user.type(await screen.findByLabelText('Version'), '0.1.0');
    await user.selectOptions(screen.getByLabelText('Status'), 'published');
    await user.type(screen.getByLabelText('Direct HTTPS URL ending in .apk'), 'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk');
    await user.type(screen.getByLabelText('File size (bytes)'), '8398489');
    await user.type(screen.getByLabelText('SHA-256 checksum'), 'c97bd9b47ca4a176da6510725b952f7aaf09c4b3a070e22aac32ea637ad25eec');
    await user.click(screen.getByLabelText(/I verified this APK is signed/i));
    await user.click(screen.getByRole('button', { name: 'Add release' }));

    expect(mockedPublishRelease).toHaveBeenCalledWith(expect.objectContaining({
      platform: 'android',
      version: '0.1.0',
      status: 'published',
      downloadUrl: 'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk',
      fileSizeBytes: 8398489,
      checksumSha256: 'c97bd9b47ca4a176da6510725b952f7aaf09c4b3a070e22aac32ea637ad25eec',
    }));
  });

  it('loads current bundled APK metadata into a draft without publishing', async () => {
    const user = userEvent.setup();
    mockedFetchReleases.mockResolvedValue({ data: [], error: null });
    mockedFetchBundledMetadata.mockResolvedValue({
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
    });

    render(<AdminReleases />);
    await user.click(await screen.findByRole('button', { name: 'Use bundled APK' }));

    expect(await screen.findByLabelText('Version')).toHaveValue('0.1.0');
    expect(screen.getByLabelText('Direct HTTPS URL ending in .apk')).toHaveValue(
      'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk',
    );
    expect(screen.getByLabelText('File size (bytes)')).toHaveValue(8398489);
    expect(screen.getByLabelText('SHA-256 checksum')).toHaveValue('c97bd9b47ca4a176da6510725b952f7aaf09c4b3a070e22aac32ea637ad25eec');
    expect(screen.getByLabelText('Status')).toHaveValue('draft');
    expect(screen.getByText(/version 0\.1\.0 \(code 1\), Android API 24\+ \(target 34\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add release' })).toBeInTheDocument();
    expect(mockedPublishRelease).not.toHaveBeenCalled();
  });
});
