import { engagementLimits } from './engagementLimits.ts';

Deno.test('manual requests do not share the legacy 50-comment automation pool', () => {
  const read = () => undefined;
  const manual = engagementLimits(read, true);
  const automated = engagementLimits(read, false);
  if (manual.p_system_limit !== 2147483647 || automated.p_system_limit !== 50) {
    throw new Error('Manual and autonomous limits were mixed');
  }
  if (manual.p_user_limit !== 5 || manual.p_repo_limit !== 2 || manual.p_cooldown_minutes !== 30) {
    throw new Error('Individual anti-spam limits were removed');
  }
});

Deno.test('explicit system limits are supported and invalid limits fail safely', () => {
  if (engagementLimits(() => '100', true).p_system_limit !== 100) throw new Error('Override ignored');
  for (const value of ['-1', '0', 'NaN', '1.5', '999999999999']) {
    if (engagementLimits(() => value, true).p_user_limit !== 5) throw new Error('Invalid limit accepted');
  }
});
