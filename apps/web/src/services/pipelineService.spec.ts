import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn(), from: vi.fn() }));
vi.mock('./supabase', () => ({
  supabase: { functions: { invoke: mocks.invoke }, from: mocks.from },
}));
import { fetchPipelineRecords } from './pipelineService';

it('uses a single request for a successful pipeline load, including an empty pipeline', async () => {
  mocks.invoke.mockResolvedValue({ data: { data: [] }, error: null });
  expect(await fetchPipelineRecords('user')).toEqual([]);
  expect(mocks.from).not.toHaveBeenCalled();
});
it('surfaces a failed fallback instead of presenting an empty pipeline', async () => {
  mocks.invoke.mockResolvedValue({ data: null, error: new Error('offline') });
  mocks.from.mockReturnValue({
    select: () => ({ eq: () => ({ abortSignal: async () => ({ error: new Error('offline') }) }) }),
  });
  await expect(fetchPipelineRecords('user')).rejects.toThrow('could not load your pipeline');
});
