import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminReleases from '@/admin/AdminReleases';
import { fetchReleases, publishRelease } from '@/admin/adminApi';

vi.mock('@/admin/adminApi', () => ({
  fetchReleases: vi.fn(),
  publishRelease: vi.fn(),
  updateRelease: vi.fn(),
}));

const mockedFetchReleases = vi.mocked(fetchReleases);
const mockedPublishRelease = vi.mocked(publishRelease);

describe('AdminReleases', () => {
  beforeEach(() => {
    mockedFetchReleases.mockReset();
    mockedPublishRelease.mockReset();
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
});
