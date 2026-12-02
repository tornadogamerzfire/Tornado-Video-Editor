import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AdminAuditLogs from '../admin/AdminAuditLogs';

vi.mock('../admin/adminApi', () => ({
  fetchAuditLogs: vi.fn(),
}));

import { fetchAuditLogs } from '../admin/adminApi';

const mockedFetch = vi.mocked(fetchAuditLogs);

describe('AdminAuditLogs', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedFetch.mockResolvedValue({
      data: [
        {
          id: 'log-1',
          admin_user_id: 'user-1',
          action: 'suspend_user',
          target_table: 'profiles',
          target_id: 'user-2',
          before_value: { suspended: false },
          after_value: { suspended: true },
          created_at: '2026-11-04T00:00:00.000Z',
        },
      ],
      count: 1,
      error: null,
    });
  });

  it('renders audit events returned by the Edge Function', async () => {
    render(<AdminAuditLogs />);
    expect(await screen.findByText('Audit logs')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('suspend_user')).toBeInTheDocument());
    expect(screen.getByText(/profiles/)).toBeInTheDocument();
  });

  it('shows an empty state when no events exist', async () => {
    mockedFetch.mockResolvedValue({ data: [], count: 0, error: null });
    render(<AdminAuditLogs />);
    expect(await screen.findByText(/No audit events recorded yet/i)).toBeInTheDocument();
  });
});
