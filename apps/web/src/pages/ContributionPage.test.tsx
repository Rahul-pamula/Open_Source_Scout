import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { ContributionPage } from './ContributionPage';
import { pipelineStage } from '../utils/pipelineStage';
import type { MissionControlContextType } from './MissionControlContext';
import type { Task } from '../types';
const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../services/supabase', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
  getGitHubTokenHeaders: () => ({}),
}));
afterEach(cleanup);
const task = (id: string, state: Task['state'], extra: Partial<Task> = {}): Task => ({
  id,
  state,
  title: `Contribution ${id}`,
  repo_name: 'owner/project',
  external_url: `https://github.com/owner/project/issues/${id}`,
  external_id: id,
  platform: 'github',
  user_id: 'user',
  created_at: '2026-12-05T00:00:00Z',
  updated_at: '2026-12-05T00:00:00Z',
  ...extra,
});
function mount(
  stage: Parameters<typeof ContributionPage>[0]['stage'],
  tasks: Task[],
  overrides: Partial<MissionControlContextType> = {},
) {
  const ctx = {
    trackedIssues: tasks,
    isTrackingLoading: false,
    trackingError: null,
    pendingIssues: {},
    handleUpdateState: vi.fn().mockResolvedValue(undefined),
    handleUpdateNotesUrl: vi.fn().mockResolvedValue(undefined),
    fetchPipeline: vi.fn().mockResolvedValue(undefined),
    openDossier: vi.fn(),
    ...overrides,
  } as unknown as MissionControlContextType;
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={ctx} />}>
          <Route path="/" element={<ContributionPage stage={stage} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return ctx;
}
it('keeps details and contribution notes hidden until a row is expanded', () => {
  mount('merged', [task('1', 'COMPLETED')]);
  expect(screen.queryByRole('link', { name: /GitHub issue/ })).toBeNull();
  expect(screen.queryByRole('textbox', { name: 'Contribution notes URL' })).toBeNull();
  const row = screen.getByRole('button', { name: /Contribution 1/ });
  fireEvent.click(row);
  expect(row.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('link', { name: /GitHub issue/ }).getAttribute('href')).toContain(
    '/issues/1',
  );
  expect(screen.getByRole('textbox', { name: 'Contribution notes URL' })).toBeTruthy();
  fireEvent.click(row);
  expect(screen.queryByRole('textbox', { name: 'Contribution notes URL' })).toBeNull();
});
it('classifies saved requests separately and clears review when returning to assigned', () => {
  expect(pipelineStage(task('1', 'DISCOVERED', { comment_status: 'uncertain' }))).toBe('saved');
  expect(pipelineStage(task('2', 'ENGAGED'))).toBe('claimed');
  expect(
    pipelineStage(task('3', 'ASSIGNED', { contribution_checklist: { under_review: true } })),
  ).toBe('review');
  const ctx = mount('review', [
    task('3', 'ASSIGNED', { contribution_checklist: { under_review: true } }),
  ]);
  fireEvent.click(screen.getByRole('button', { name: /Contribution 3/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Back to assigned' }));
  expect(ctx.handleUpdateState).toHaveBeenCalledWith('3', 'ASSIGNED');
});
it('searches rows and can group matching results by repository', () => {
  mount('claimed', [task('1', 'ENGAGED'), task('2', 'ENGAGED', { repo_name: 'another/repo' })]);
  fireEvent.change(screen.getByRole('textbox', { name: 'Search contributions' }), {
    target: { value: 'another' },
  });
  expect(screen.queryByRole('button', { name: /Contribution 1/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Contribution 2/ })).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox', { name: 'Group contributions' }), {
    target: { value: 'repo' },
  });
  expect(screen.getByRole('region', { name: 'another/repo' })).toBeTruthy();
});
it('recovery only invokes a GitHub read check and refreshes the pipeline', async () => {
  mocks.invoke.mockResolvedValue({ data: { message: 'No matching comment found.' }, error: null });
  const ctx = mount('saved', [task('1', 'DISCOVERED', { comment_status: 'uncertain' })]);
  fireEvent.click(screen.getByRole('button', { name: /Contribution 1/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Check GitHub' }));
  await waitFor(() => expect(ctx.fetchPipeline).toHaveBeenCalled());
  expect(mocks.invoke).toHaveBeenCalledWith(
    'tracking',
    expect.objectContaining({ body: { action: 'reconcile', id: '1' } }),
  );
  expect(mocks.invoke.mock.calls.some(([name]) => name === 'engage')).toBe(false);
  expect(screen.getByRole('status').textContent).toContain('No matching comment');
});
it('does not hide failed stage changes', async () => {
  mount('claimed', [task('1', 'ENGAGED')], {
    handleUpdateState: vi.fn().mockRejectedValue(new Error('Connection lost')),
  });
  fireEvent.click(screen.getByRole('button', { name: /Contribution 1/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Mark assigned' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Connection lost'));
});

it('offers interview preparation only after merge and copies an evidence outline without API calls', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  try {
    mount('merged', [
      task('9', 'COMPLETED', { pr_url: 'https://github.com/owner/project/pull/21' }),
    ]);
    expect(screen.queryByText('Prepare interview notes')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Contribution 9/ }));
    const summary = screen.getByText('Prepare interview notes');
    expect(summary.closest('details')?.open).toBe(false);
    fireEvent.click(summary);
    fireEvent.click(screen.getByRole('button', { name: 'Copy notes template' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toContain('https://github.com/owner/project/pull/21');
    expect(writeText.mock.calls[0][0]).toContain('[What did I personally change?');
    expect(writeText.mock.calls[0][0]).not.toContain('I identified and resolved');
    expect(mocks.invoke).not.toHaveBeenCalled();
    cleanup();
    mount('review', [task('10', 'ASSIGNED', { contribution_checklist: { under_review: true } })]);
    fireEvent.click(screen.getByRole('button', { name: /Contribution 10/ }));
    expect(screen.queryByText('Prepare interview notes')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
