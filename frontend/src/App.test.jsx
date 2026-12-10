import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { api } from './api';
import App from './App';

describe('EduSupport frontend', () => {
  it('renders a student-only public registration option', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('not signed in'));
    render(<App />);
    expect(await screen.findByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /create student account/i }));
    expect(screen.getByText(/public registration is available for students only/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toBeRequired();
  });

  it('sends cookies and surfaces API errors', async () => {
    global.fetch = vi.fn().mockResolvedValue({ status: 403, ok: false, headers: { get: () => 'application/json' }, json: async () => ({ error: 'Forbidden' }) });
    await expect(api('/students')).rejects.toThrow('Forbidden');
    expect(global.fetch).toHaveBeenCalledWith('/api/students', expect.objectContaining({ credentials: 'include' }));
  });

  it('uses one top-right account menu for profile editing and sign-out', async () => {
    const user = { id: 'student-1', name: 'Synthetic Student', email: 'student@example.test', role: 'Student' };
    global.fetch = vi.fn(async (url, options = {}) => {
      const method = options.method || 'GET';
      let data = {};
      if (url.endsWith('/auth/me')) data = { user };
      else if (url.endsWith('/auth/profile')) data = { user: { ...user, name: 'Updated Student' } };
      else if (url.endsWith('/students')) data = { students: [] };
      else if (url.endsWith('/counselling-cases')) data = { cases: [] };
      return { status: 200, ok: true, headers: { get: () => 'application/json' }, json: async () => method === 'PATCH' ? data : data };
    });
    render(<App />);
    await screen.findByRole('heading', { name: /welcome,/i });
    fireEvent.click(screen.getByRole('button', { name: /open profile menu/i }));
    expect(screen.getAllByText('Synthetic Student').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('menuitem', { name: /edit profile/i }));
    const nameField = screen.getByLabelText('Name');
    fireEvent.change(nameField, { target: { value: 'Updated Student' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/auth/profile', expect.objectContaining({ method: 'PATCH' })));
    expect(await screen.findByText('Profile updated.')).toBeInTheDocument();
    expect(document.querySelectorAll('.sidebar .profile-card')).toHaveLength(0);
  });

  it('shows a student-focused home and downloads the report from My progress', async () => {
    const user = { id: 'student-2', name: 'Student Example', email: 'student2@example.test', role: 'Student' };
    const student = { id: 'profile-2', ownerId: user.id, name: user.name, email: user.email, grade: 82, attendance: 91, engagement: 7.5, synthetic: true };
    global.fetch = vi.fn(async url => {
      let data = {};
      if (url.endsWith('/auth/me')) data = { user };
      else if (url.endsWith('/students')) data = { students: [student] };
      else if (url.endsWith('/counselling-cases')) data = { cases: [] };
      else if (url.endsWith('/progress')) data = { progress: [{ id: 'progress-1', occurredAt: '2025-01-02T10:00:00.000Z', observation: 'Recorded study milestone', milestone: 'Study plan started' }] };
      else if (url.endsWith('/report.csv')) return { status: 200, ok: true, headers: { get: () => 'text/csv' }, text: async () => 'record_type,detail\\n' };
      return { status: 200, ok: true, headers: { get: () => 'application/json' }, json: async () => data };
    });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:report') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<App />);
    expect(await screen.findByRole('heading', { name: /welcome,/i })).toBeInTheDocument();
    expect(screen.queryByText('High risk flags')).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'My progress' })[0]);
    expect(await screen.findByRole('heading', { name: 'My progress' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Download report' }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/students/profile-2/report.csv', expect.objectContaining({ credentials: 'include' })));
    expect(await screen.findByText('Progress report downloaded. It contains saved records only.')).toBeInTheDocument();
  });
});
