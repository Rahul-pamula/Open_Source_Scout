export async function engagementKey(repo: string, issueNumber: number, intent: string, draft: string, userId: string): Promise<string> {
    const normalizedComment = draft.trim().replace(/\s+/g, ' ');
    const payload = JSON.stringify([userId, repo.toLowerCase(), issueNumber, intent, normalizedComment]);
    const encoder = new TextEncoder();
    const data = encoder.encode(payload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
