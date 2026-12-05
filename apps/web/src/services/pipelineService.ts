import { supabase } from './supabase';
import type { Task } from '../types';

export async function fetchPipelineRecords(userId: string): Promise<Task[]> {
  const { data, error } = await supabase.functions.invoke('tracking', {
    body: { action: 'list' },
    signal: AbortSignal.timeout(15000),
  });
  // The backend already merges current and legacy records. Do not fetch them again.
  if (!error && Array.isArray(data?.data)) return data.data;

  const [tasks, legacy] = await Promise.all([
    supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .abortSignal(AbortSignal.timeout(15000)),
    supabase
      .from('tracked_issues')
      .select('*')
      .eq('user_id', userId)
      .abortSignal(AbortSignal.timeout(15000)),
  ]);
  if (tasks.error || legacy.error)
    throw new Error('We could not load your pipeline. Please try again.');
  return [...(legacy.data ?? []), ...(tasks.data ?? [])];
}
