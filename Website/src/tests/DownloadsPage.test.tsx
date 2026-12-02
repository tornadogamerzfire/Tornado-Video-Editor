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
});
