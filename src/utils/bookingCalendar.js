import { localDate, weekdayKey } from './bookingTime';

export const HOUR_PX = 64;

export const RESOURCE_COLORS = [
  { bg: 'rgba(75, 123, 255, 0.2)', border: '#4b7bff' },
  { bg: 'rgba(40, 199, 111, 0.22)', border: '#28c76f' },
  { bg: 'rgba(255, 159, 67, 0.28)', border: '#ff9f43' },
  { bg: 'rgba(139, 92, 246, 0.22)', border: '#8b5cf6' },
  { bg: 'rgba(6, 182, 212, 0.22)', border: '#06b6d4' },
  { bg: 'rgba(234, 84, 85, 0.18)', border: '#ea5455' },
  { bg: 'rgba(202, 138, 4, 0.22)', border: '#ca8a04' },
  { bg: 'rgba(219, 39, 119, 0.18)', border: '#db2777' },
];

export function parseDate(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date, days) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Monday-start week, matching a work calendar. */
export function startOfWeek(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = copy.getDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  copy.setDate(copy.getDate() + delta);
  return copy;
}

export function weekDays(anchor) {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function monthCells(anchor) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  if (cells[35].getMonth() !== anchor.getMonth()) return cells.slice(0, 35);
  return cells;
}

export function visibleBounds(anchorIso, view) {
  const anchor = parseDate(anchorIso);
  const days = view === 'month' ? monthCells(anchor) : weekDays(anchor);
  return {
    from: localDate(days[0]),
    to: localDate(days[days.length - 1]),
    days,
  };
}

export function shiftAnchor(anchorIso, view, direction) {
  const anchor = parseDate(anchorIso);
  if (view === 'month') {
    return localDate(new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1));
  }
  return localDate(addDays(anchor, direction * 7));
}

export function periodTitle(anchorIso, days, view, locale) {
  if (view === 'month') {
    return parseDate(anchorIso).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  }
  const start = days[0];
  const end = days[days.length - 1];
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    const monthYear = end.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    return `${start.getDate()} – ${end.getDate()} ${monthYear}`;
  }
  const startLabel = start.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const endLabel = end.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${startLabel} – ${endLabel}`;
}

export function wallParts(iso) {
  const match = String(iso || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  return { date: match[1], minutes: Number(match[2]) * 60 + Number(match[3]) };
}

export function sliceOnDay(booking, dayIso) {
  const start = wallParts(booking.starts_at);
  const end = wallParts(booking.planned_ends_at || booking.starts_at);
  if (!start || !end) return null;
  if (dayIso < start.date || dayIso > end.date) return null;
  const startMin = dayIso === start.date ? start.minutes : 0;
  const endMin = dayIso === end.date ? end.minutes : 24 * 60;
  if (endMin <= startMin) return null;
  return { start: startMin, end: endMin };
}

const WALK_IN_CREATE_MS = 2 * 60 * 1000;

/** Walk-in check-ins start on the Check in board. Pre-bookings stay on the calendar. */
export function isWalkInCheckin(booking) {
  if (!booking) return false;
  if (booking.walk_in === true || booking.walkIn === true) return true;
  if (!booking.checked_in_at) return false;
  const created = Date.parse(booking.created_at || booking.createdAt);
  const checked = Date.parse(booking.checked_in_at);
  if (!Number.isFinite(created) || !Number.isFinite(checked)) return false;
  return Math.abs(checked - created) <= WALK_IN_CREATE_MS;
}

export function resourceColor(resources, resourceId) {
  const index = resources.findIndex((resource) => String(resource.id) === String(resourceId));
  return RESOURCE_COLORS[(index < 0 ? 0 : index) % RESOURCE_COLORS.length];
}

export function defaultMinutes(resources, day) {
  const key = weekdayKey(localDate(day));
  let start = null;
  resources.forEach((resource) => {
    const hours = resource.opening_hours?.[key];
    if (!hours?.open) return;
    const [hour, minute] = hours.open.split(':').map(Number);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return;
    const minutes = hour * 60 + minute;
    start = start == null ? minutes : Math.min(start, minutes);
  });
  return start == null ? 9 * 60 : start;
}

export function gridWindow(resources, days, bookings) {
  let start = 8 * 60;
  let end = 21 * 60;
  let sawHours = false;
  days.forEach((day) => {
    const key = weekdayKey(localDate(day));
    resources.forEach((resource) => {
      const hours = resource.opening_hours?.[key];
      if (!hours?.open || !hours?.close) return;
      const [openH, openM] = hours.open.split(':').map(Number);
      const [closeH, closeM] = hours.close.split(':').map(Number);
      if (![openH, openM, closeH, closeM].every(Number.isFinite)) return;
      sawHours = true;
      start = Math.min(start, openH * 60 + openM);
      end = Math.max(end, closeH * 60 + closeM);
    });
  });
  if (!sawHours) {
    start = 8 * 60;
    end = 21 * 60;
  }
  bookings.forEach((booking) => {
    days.forEach((day) => {
      const slice = sliceOnDay(booking, localDate(day));
      if (!slice) return;
      start = Math.min(start, slice.start);
      end = Math.max(end, slice.end);
    });
  });
  start = Math.max(0, Math.floor(start / 60) * 60);
  end = Math.min(24 * 60, Math.ceil(end / 60) * 60);
  if (end <= start) end = Math.min(24 * 60, start + 60);
  return { start, end };
}

export function layoutDayEvents(events) {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.end - b.end);
  const clusters = [];
  let group = [];
  let groupEnd = -1;
  sorted.forEach((event) => {
    if (!group.length || event.start < groupEnd) {
      group.push(event);
      groupEnd = Math.max(groupEnd, event.end);
    } else {
      clusters.push(group);
      group = [event];
      groupEnd = event.end;
    }
  });
  if (group.length) clusters.push(group);

  const placed = [];
  clusters.forEach((cluster) => {
    const columns = [];
    const local = [];
    cluster.forEach((event) => {
      let col = columns.findIndex((column) => column.end <= event.start);
      if (col === -1) {
        col = columns.length;
        columns.push({ end: event.end });
      } else {
        columns[col].end = Math.max(columns[col].end, event.end);
      }
      local.push({ ...event, col });
    });
    local.forEach((item) => placed.push({ ...item, cols: columns.length }));
  });
  return placed;
}

const RELEASED = new Set(['cancelled', 'no_show']);

function span(booking) {
  const start = Date.parse(booking.checked_in_at || booking.starts_at);
  const end = Date.parse(booking.checked_out_at || booking.planned_ends_at);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : null;
}

/**
 * For each booking on a shared resource, the most people booked at once while it runs,
 * so the calendar can show "12 / 40". Other bookings are returned unchanged.
 */
export function withSharedFill(bookings, resources) {
  const capacityOf = new Map((resources || []).map((resource) => [String(resource.id), Number(resource.capacity) || 0]));
  const live = bookings
    .filter((booking) => booking.booking_mode === 'shared' && !RELEASED.has(booking.status))
    .map((booking) => ({ booking, span: span(booking) }))
    .filter((row) => row.span);

  return bookings.map((booking) => {
    const own = live.find((row) => row.booking === booking);
    if (!own) return booking;
    const sameResource = live.filter((row) => String(row.booking.resource_id) === String(booking.resource_id));
    const moments = sameResource
      .map((row) => row.span.start)
      .filter((at) => at >= own.span.start && at < own.span.end)
      .concat(own.span.start);
    const used = Math.max(
      ...moments.map((at) =>
        sameResource
          .filter((row) => row.span.start <= at && row.span.end > at)
          .reduce((sum, row) => sum + (Number(row.booking.slot_people ?? row.booking.people) || 0), 0)
      )
    );
    const capacity = capacityOf.get(String(booking.resource_id)) || Number(booking.capacity) || 0;
    return { ...booking, fill: { used, capacity } };
  });
}
