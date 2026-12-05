import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DossierPanel } from './DossierPanel';
import type { Task } from '../types';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  profile: { custom_comment_enabled: false, custom_comment_text: '' },
}));
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ session: null, userProfile: mocks.profile }),
}));
vi.mock('../services/supabase', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
  getGitHubTokenHeaders: () => ({}),
}));
const issue = {
  id: '1',
  title: 'Improve keyboard navigation',
  body: '## Expected behavior\nUse arrow keys to move between results.',
  labels: ['enhancement'],
  state: 'open',
  isAssigned: false,
};
const props = { owner: 'example', repo: 'search', number: '1', onClose: vi.fn() };
afterEach(cleanup);
beforeEach(() => {
  mocks.profile = { custom_comment_enabled: false, custom_comment_text: '' };
  mocks.invoke.mockReset().mockResolvedValue({ data: { data: issue }, error: null });
});

it('loads only GitHub facts and opens a ready-to-edit request without AI or template cards', async () => {
  render(<DossierPanel {...props} />);
  const editor = await screen.findByRole('textbox', { name: 'Comment Draft Editor' });
  expect((editor as HTMLTextAreaElement).value).toContain("I'm interested");
  expect(screen.queryByRole('heading', { name: 'Expected behavior' })).toBeNull();
  expect(screen.queryByText('Issue description')).toBeNull();
  expect(
    screen.queryByText(/SCOUT AI ANALYSIS|CHEAT-SHEET|Request Assignment|Express Interest/),
  ).toBeNull();
  expect(mocks.invoke).toHaveBeenCalledTimes(1);
  expect(mocks.invoke.mock.calls[0][0]).toBe('dossier');
  expect(mocks.invoke.mock.calls[0][1].body.action).toBe('get_issue');
  fireEvent.change(editor, { target: { value: '   ' } });
  expect(
    (screen.getByRole('button', { name: 'Post comment on GitHub' }) as HTMLButtonElement).disabled,
  ).toBe(true);
});

it('posts only the reviewed message and keeps confirmed success if pipeline refresh fails', async () => {
  mocks.profile = { custom_comment_enabled: true, custom_comment_text: 'My saved request.' };
  const onUpdated = vi.fn().mockRejectedValue(new Error('refresh unavailable'));
  render(<DossierPanel {...props} onUpdated={onUpdated} />);
  const editor = await screen.findByRole('textbox', { name: 'Comment Draft Editor' });
  expect((editor as HTMLTextAreaElement).value).toBe('My saved request.');
  fireEvent.change(editor, { target: { value: 'I can add focus handling and tests.' } });
  expect(mocks.invoke).toHaveBeenCalledTimes(1);
  mocks.invoke.mockResolvedValueOnce({
    data: { data: { commentId: 'demo-comment' } },
    error: null,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Post comment on GitHub' }));
  await screen.findByRole('heading', { name: 'Comment Posted' });
  await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
  expect(mocks.invoke.mock.calls[1][0]).toBe('engage');
  expect(mocks.invoke.mock.calls[1][1].body.draft).toBe('I can add focus handling and tests.');
  expect(screen.queryByRole('button', { name: 'Post comment on GitHub' })).toBeNull();
});

it('preserves the edited message and prevents blind retries after an uncertain response', async () => {
  render(<DossierPanel {...props} />);
  const editor = await screen.findByRole('textbox', { name: 'Comment Draft Editor' });
  fireEvent.change(editor, { target: { value: 'Keep my reviewed request.' } });
  mocks.invoke.mockResolvedValueOnce({ data: null, error: { message: 'fetch failed' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post comment on GitHub' }));
  await screen.findByRole('alert');
  expect(screen.getByRole('alert').textContent).toContain('Check GitHub');
  expect((editor as HTMLTextAreaElement).value).toBe('Keep my reviewed request.');
  expect(
    (screen.getByRole('button', { name: 'Post comment on GitHub' }) as HTMLButtonElement).disabled,
  ).toBe(true);
});

it('allows an explicit retry when loading fails without exposing raw Edge Function errors', async () => {
  mocks.invoke.mockResolvedValueOnce({
    data: null,
    error: { message: 'Edge Function returned a non-2xx status code' },
  });
  render(<DossierPanel {...props} />);
  expect((await screen.findByRole('alert')).textContent).toContain("couldn't load");
  expect(screen.queryByText(/non-2xx/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByRole('textbox', { name: 'Comment Draft Editor' });
});

it('keeps an already requested issue in the pipeline instead of offering duplicate requests', async () => {
  render(
    <DossierPanel
      {...props}
      trackedIssue={{ state: 'ENGAGED', comment_status: 'confirmed' } as Task}
    />,
  );
  await screen.findByRole('heading', { name: issue.title });
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByText(/already in your pipeline/)).toBeTruthy();
});

it('does not offer a request for closed or assigned GitHub issues', async () => {
  mocks.invoke.mockResolvedValueOnce({
    data: { data: { ...issue, state: 'closed' } },
    error: null,
  });
  render(<DossierPanel {...props} />);
  await screen.findByRole('heading', { name: issue.title });
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByText(/closed or already assigned/)).toBeTruthy();
});
