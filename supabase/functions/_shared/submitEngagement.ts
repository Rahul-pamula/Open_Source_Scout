/** The external write is performed exactly once after a durable reservation. */
export async function submitEngagement(steps: {
  save: () => Promise<{ id: string }>;
  reserve: () => Promise<string>;
  markUncertain: (id: string) => Promise<void>;
  post: (body: string) => Promise<{ commentId: string; url: string }>;
  confirm: (id: string, key: string, commentId: string) => Promise<void>;
}, draft: string) {
  const task = await steps.save();
  const key = await steps.reserve();
  await steps.markUncertain(task.id);
  const result = await steps.post(`${draft.trim()}\n\n<!-- gitpick:${key} -->`);
  try {
    await steps.confirm(task.id, key, result.commentId);
    return { ...result, trackingPending: false };
  } catch {
    // The GitHub write succeeded. Do not turn a tracking failure into a request to repost.
    return { ...result, trackingPending: true };
  }
}
