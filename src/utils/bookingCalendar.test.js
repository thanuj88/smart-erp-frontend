import { isWalkInCheckin, withSharedFill } from './bookingCalendar';

const resources = [{ id: 'hall', capacity: 40 }, { id: 'room', capacity: 20 }];

const at = (hhmm) => `2026-12-14T${hhmm}:00+05:30`;

const booking = (id, from, to, people, extra = {}) => ({
  id,
  resource_id: 'hall',
  booking_mode: 'shared',
  status: 'reserved',
  starts_at: at(from),
  planned_ends_at: at(to),
  people,
  ...extra,
});

describe('shared fill on the calendar', () => {
  it('shows the busiest moment of each shared booking', () => {
    const rows = withSharedFill(
      [booking('a', '10:00', '11:00', 12), booking('b', '10:30', '11:30', 8), booking('c', '11:00', '12:00', 5)],
      resources
    );
    expect(rows[0].fill).toEqual({ used: 20, capacity: 40 });
    expect(rows[1].fill).toEqual({ used: 20, capacity: 40 });
    expect(rows[2].fill).toEqual({ used: 13, capacity: 40 });
  });

  it('counts a private hire as the whole resource, not the guest count', () => {
    const rows = withSharedFill(
      [booking('a', '10:00', '11:00', 8, { slot_people: 40 })],
      resources
    );
    expect(rows[0].fill).toEqual({ used: 40, capacity: 40 });
  });

  it('leaves out cancelled bookings and exclusive resources', () => {
    const rows = withSharedFill(
      [
        booking('a', '10:00', '11:00', 12),
        booking('b', '10:00', '11:00', 30, { status: 'cancelled' }),
        booking('c', '10:00', '11:00', 4, { resource_id: 'room', booking_mode: 'exclusive' }),
      ],
      resources
    );
    expect(rows[0].fill).toEqual({ used: 12, capacity: 40 });
    expect(rows[1].fill).toBeUndefined();
    expect(rows[2].fill).toBeUndefined();
  });
});

describe('walk-in check-ins on the calendar', () => {
  it('treats a session created already checked in as a walk-in', () => {
    expect(isWalkInCheckin({
      status: 'checked_in',
      walk_in: true,
      checked_in_at: '2026-12-25T13:15:54+02:00',
      created_at: '2026-12-25T11:15:54.183Z',
    })).toBe(true);
    expect(isWalkInCheckin({
      status: 'checked_in',
      checked_in_at: '2026-12-25T13:15:54+02:00',
      created_at: '2026-12-25T11:15:54.183Z',
    })).toBe(true);
  });

  it('keeps a pre-booking on the calendar after it is checked in', () => {
    expect(isWalkInCheckin({
      status: 'reserved',
      checked_in_at: null,
      created_at: '2026-12-24T16:47:22.310Z',
    })).toBe(false);
    expect(isWalkInCheckin({
      status: 'checked_in',
      checked_in_at: '2026-12-25T15:02:00+02:00',
      created_at: '2026-12-24T10:00:00.000Z',
    })).toBe(false);
  });
});
