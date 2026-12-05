/** Manual requests use individual limits; legacy automation keeps its shared safety budget. */
export function engagementLimits(read: (name: string) => string | undefined, manual: boolean) {
  const limit = (name: string, fallback: number) => {
    const value = Number(read(name));
    return Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : fallback;
  };
  return {
    p_user_limit: limit('SCOUT_GLOBAL_DAILY_LIMIT', 5),
    p_repo_limit: limit('SCOUT_REPO_DAILY_LIMIT', 2),
    p_cooldown_minutes: limit('SCOUT_REPO_COOLDOWN_MINUTES', 30),
    p_system_limit: manual
      ? limit('GITPICK_MANUAL_SYSTEM_DAILY_LIMIT', 2147483647)
      : limit('SCOUT_HARD_GLOBAL_DAILY_BUDGET', 50),
  };
}
