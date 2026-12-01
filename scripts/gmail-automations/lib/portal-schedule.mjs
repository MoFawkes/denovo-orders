// Decides whether an hourly (scheduled) run may submit to the Portal.
// Scheduled submission is on by default (the November 2026 trial week was
// signed off). Set the repository variable PORTAL_SCHEDULED_ENABLED to '0'
// as a kill switch to stop hourly runs submitting; any other value, or no
// value, leaves it on.
export function scheduledSubmissionEnabled(env) {
  return String(env.PORTAL_SCHEDULED_ENABLED ?? '').trim() !== '0';
}
