export const DEFAULT_CANCEL_GRACE_MINUTES = 10;

export function cancelGraceMinutes(settings) {
  const number = Number(settings?.cancelGraceMinutes);
  if (!Number.isFinite(number)) return DEFAULT_CANCEL_GRACE_MINUTES;
  return Math.min(24 * 60, Math.max(0, Math.round(number)));
}

export function cancelChargeRequired(booking, settings, now = Date.now()) {
  if (!booking || booking.status !== 'checked_in') return false;
  const started = Date.parse(booking.checked_in_at || booking.starts_at);
  if (!Number.isFinite(started)) return false;
  return now - started >= cancelGraceMinutes(settings) * 60 * 1000;
}
