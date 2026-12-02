import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

describe('App', () => {
  it('renders the home page and navigation links', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/Tornado Video Editor/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Downloads/i })).toBeInTheDocument();
    // No Google login UI anywhere in the shell.
    expect(screen.queryByText(/Sign in with Google/i)).not.toBeInTheDocument();
  });
});
