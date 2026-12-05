import { supabase } from './supabase';
import type { Task } from '../types';

export async function fetchPipelineRecords(_userId: string): Promise<Task[]> {
  const { data, error } = await supabase.functions.invoke('tracking', {
    body: { action: 'list' },
    signal: AbortSignal.timeout(15000),
  });
  // The backend already merges current and legacy records. Do not fetch them again.
  if (!error && Array.isArray(data?.data)) return data.data;

  throw new Error('We could not load your pipeline. Please try again.');
}
