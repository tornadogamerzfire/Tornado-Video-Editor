import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const supabase = vi.hoisted(() => ({
  isSupabaseConfigured: vi.fn(),
  getSupabaseClient: vi.fn(),
}));

vi.mock('@/lib/supabaseClient', () => supabase);

import Downloads from '@/pages/Downloads';

describe('Downloads page configuration states', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('shows an unavailable state instead of a loading state when Supabase is not configured', () => {
    supabase.isSupabaseConfigured.mockReturnValue(false);

    render(<Downloads />);

    expect(screen.getByText(/Supabase is not configured/i)).toBeInTheDocument();
    expect(screen.queryByText(/Configuring Supabase/i)).not.toBeInTheDocument();
  });

  it('shows an error when Supabase is configured but its client cannot initialize', () => {
    supabase.isSupabaseConfigured.mockReturnValue(true);
    supabase.getSupabaseClient.mockReturnValue(null);

    render(<Downloads />);

    expect(screen.getByText(/client could not be initialized/i)).toBeInTheDocument();
    expect(screen.queryByText(/Loading releases/i)).not.toBeInTheDocument();
  });

  it('shows the published Android release metadata and uses its verified HTTPS download URL', async () => {
    supabase.isSupabaseConfigured.mockReturnValue(true);
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockResolvedValue({
      data: [{
        id: 'release-1',
        platform: 'android',
        version: '0.1.0',
        status: 'published',
        release_notes: 'Signed production release',
        download_url: 'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk',
        file_size_bytes: 8398489,
        checksum_sha256: 'c'.repeat(64),
        min_supported_version: '1.0.0',
        published_at: '2026-12-02T10:00:00Z',
      }],
      error: null,
    });
    supabase.getSupabaseClient.mockReturnValue({ from: vi.fn().mockReturnValue(query) });

    render(<Downloads />);

    expect(await screen.findByRole('heading', { name: 'Tornado Video Editor' })).toBeInTheDocument();
    expect(screen.getByText('Version 0.1.0')).toBeInTheDocument();
    expect(screen.getByText('Android 7.0+ (API 24+)')).toBeInTheDocument();
    expect(screen.getByText('Signed production release')).toBeInTheDocument();
    expect(screen.getByText(`SHA-256: ${'c'.repeat(64)}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download APK' })).toHaveAttribute(
      'href',
      'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk',
    );
  });

  it('shows the unavailable release state when Supabase has no published release', async () => {
    supabase.isSupabaseConfigured.mockReturnValue(true);
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [], error: null });
    supabase.getSupabaseClient.mockReturnValue({ from: vi.fn().mockReturnValue(query) });

    render(<Downloads />);

    expect(await screen.findByText(/No complete Android release has been published through release management/i)).toBeInTheDocument();
    expect(screen.queryByText(/unsigned build artifacts/i)).not.toBeInTheDocument();
  });
});
