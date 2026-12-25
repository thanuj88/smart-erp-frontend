export function localDate(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Wall-clock timestamp with the browser offset, which is what slot locks are keyed on. */
export function toOffsetIso(date) {
  const pad = (value) => String(value).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

export function fromLocalInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return toOffsetIso(date);
}

export function timeLabel(minutes) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function weekdayKey(dateStr) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

export function newIdempotencyKey() {
  return `bk${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.replace(/[^A-Za-z0-9_-]/g, '');
}

export function bookingStartMs(date, startTime) {
  if (!date || !startTime) return NaN;
  return new Date(`${date}T${startTime}:00`).getTime();
}

export const CHECKIN_EARLY_MINUTES = 30;

export function checkInOpensAt(startsAt) {
  const start = Date.parse(startsAt);
  return Number.isFinite(start) ? start - CHECKIN_EARLY_MINUTES * 60 * 1000 : NaN;
}

/** Booked guests can check in from 30 minutes before the booking time. */
export function canCheckInBooked(booking, now = Date.now()) {
  const opens = checkInOpensAt(booking?.starts_at);
  return Number.isFinite(opens) && Number(now) >= opens;
}

/** Pre-bookings can only start now or later. Walk-in check-in stays on the Check in board. */
export function isPastBooking(date, startTime, now = new Date()) {
  if (!date) return false;
  const today = localDate(now);
  if (date < today) return true;
  if (!startTime) return false;
  const start = bookingStartMs(date, startTime);
  return Number.isFinite(start) && start < now.getTime();
}
