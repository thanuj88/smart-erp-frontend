import { localDate } from './bookingTime';

const WAITING = new Set(['pending', 'reserved']);
const LIVE = new Set(['pending', 'reserved', 'checked_in']);

export function heldPeople(booking, resource) {
  const capacity = Number(resource?.capacity) || Number(booking?.capacity) || 0;
  const exclusive = resource?.booking_mode !== 'shared' || booking?.book_whole || booking?.exclusive;
  if (exclusive) return capacity || Number(booking?.slot_people) || Number(booking?.people) || 0;
  return Number(booking?.slot_people ?? booking?.people) || 0;
}

function span(booking, now) {
  const start = Date.parse(
    booking.status === 'checked_in'
      ? (booking.checked_in_at || booking.starts_at)
      : booking.starts_at
  );
  let end = Date.parse(booking.planned_ends_at);
  // Guests still checked in keep their places, even after the planned end.
  if (booking.status === 'checked_in' && Number.isFinite(now)) {
    end = Math.max(end, now);
  }
  return Number.isFinite(start) && Number.isFinite(end) ? { start, end } : null;
}

/** Reserved guests hold places while overlapping, or through the rest of their scheduled day if late. */
export function holdsWindow(booking, from, to, now = from, holdLate = true) {
  if (!LIVE.has(booking?.status)) return false;
  const window = span(booking, now);
  if (!window) return false;
  if (window.start < to && window.end > from) return true;
  // People still inside count against later bookings on the same day.
  if (
    booking.status === 'checked_in'
    && from >= now
    && localDate(new Date(from)) === localDate(new Date(now))
  ) {
    return true;
  }
  return holdLate
    && WAITING.has(booking.status)
    && window.start <= now
    && from <= now
    && to > now
    && localDate(new Date(window.start)) === localDate(new Date(now));
}

export function occupancy(bookings, resource, from, to, now = from, holdLate = true) {
  const capacity = Number(resource?.capacity) || 0;
  const here = (bookings || []).filter((booking) => String(booking.resource_id) === String(resource?.id));
  const holding = here.filter((booking) => holdsWindow(booking, from, to, now, holdLate));
  const inside = here
    .filter((booking) => booking.status === 'checked_in')
    .reduce((sum, booking) => sum + (Number(booking.people) || 0), 0);
  const bookedAhead = here
    .filter((booking) => WAITING.has(booking.status))
    .reduce((sum, booking) => sum + (Number(booking.people) || 0), 0);
  const used = holding.reduce((sum, booking) => sum + heldPeople(booking, resource), 0);
  const held = capacity ? Math.min(capacity, used) : used;
  return {
    inside,
    bookedAhead,
    held,
    remaining: Math.max(0, capacity - held),
    capacity,
  };
}

export function walkInWindow(now, minutes) {
  const from = Number(now) || Date.now();
  const duration = Math.max(1, Number(minutes) || 1) * 60 * 1000;
  return { from, to: from + duration };
}

export function bookingWindow(date, startTime, minutes) {
  const from = new Date(`${date}T${startTime}:00`).getTime();
  const duration = Math.max(1, Number(minutes) || 1) * 60 * 1000;
  return { from, to: from + duration };
}

export function placesAt(bookings, resource, date, startTime, minutes, now = Date.now()) {
  if (!date || !startTime) {
    return occupancy(bookings, resource, now, now, now);
  }
  const session = bookingWindow(date, startTime, minutes);
  return occupancy(bookings, resource, session.from, session.to, now, false);
}
