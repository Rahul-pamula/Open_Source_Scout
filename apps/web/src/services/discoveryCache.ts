import type { ScoutedIssue } from '../types';

const KEYS = ['scout_discovered_issues', 'scout_last_scan_time'];

export function scopeDiscoveryCache(scope: string | null): boolean {
  try {
    const changed = sessionStorage.getItem('gitpick_discovery_scope') !== scope;
    if (changed || !scope) clearDiscoveryCache();
    if (scope) sessionStorage.setItem('gitpick_discovery_scope', scope);
    else sessionStorage.removeItem('gitpick_discovery_scope');
    return changed;
  } catch {
    return true;
  }
}

export function clearDiscoveryCache() {
  try {
    for (const key of KEYS) sessionStorage.removeItem(key);
  } catch {
    // Storage may be disabled; discovery still works in memory.
  }
}

export function readDiscoveryCache(): { issues: ScoutedIssue[]; scannedAt: number | null } {
  try {
    const scannedAt = Number(sessionStorage.getItem(KEYS[1]));
    const issues: unknown = JSON.parse(sessionStorage.getItem(KEYS[0]) || '[]');
    if (
      !Number.isFinite(scannedAt) ||
      scannedAt <= 0 ||
      Date.now() - scannedAt > 15 * 60 * 1000 ||
      scannedAt > Date.now() ||
      !Array.isArray(issues) ||
      !issues.every(
        (issue) =>
          issue &&
          typeof issue.url === 'string' &&
          typeof issue.title === 'string' &&
          typeof issue.repoName === 'string',
      )
    ) {
      clearDiscoveryCache();
      return { issues: [], scannedAt: null };
    }
    return { issues, scannedAt };
  } catch {
    clearDiscoveryCache();
    return { issues: [], scannedAt: null };
  }
}

export function writeDiscoveryCache(issues: ScoutedIssue[], scannedAt: number | null) {
  try {
    sessionStorage.setItem(KEYS[0], JSON.stringify(issues));
    if (scannedAt) sessionStorage.setItem(KEYS[1], String(scannedAt));
    else sessionStorage.removeItem(KEYS[1]);
  } catch {
    // A full or unavailable cache must not interrupt the user.
  }
}
