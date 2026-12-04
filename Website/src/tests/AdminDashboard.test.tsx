import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import AdminDashboard from '@/admin/AdminDashboard';
import { fetchAdminStats } from '@/admin/adminApi';

vi.mock('@/admin/adminApi', () => ({ fetchAdminStats: vi.fn() }));

const mockedFetchStats = vi.mocked(fetchAdminStats);

describe('AdminDashboard', () => {
  beforeEach(() => {
    mockedFetchStats.mockReset();
    mockedFetchStats.mockResolvedValue({
      totalAccounts: 2,
      totalDevices: 0,
      recentReleases: [],
      announcements: [],
      models: [],
    });
  });

  it('shows dashboard metrics without developer implementation notes', async () => {
    render(<AdminDashboard />);
    expect(await screen.findByText('Total registered accounts')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByText(/historical login|adminApi\.ts|Edge Functions/i)).not.toBeInTheDocument();
  });
});
