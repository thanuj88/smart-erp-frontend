import { heldPeople, holdsWindow, occupancy, placesAt, walkInWindow } from './floorCapacity';

const hall = { id: 'hall', capacity: 20, booking_mode: 'shared' };
const court = { id: 'court', capacity: 4, booking_mode: 'exclusive' };
const now = Date.parse('2026-12-23T13:38:00+02:00');

const booking = (extra = {}) => ({
  id: 'b1',
  resource_id: 'hall',
  status: 'reserved',
  starts_at: '2026-12-23T13:00:00+02:00',
  planned_ends_at: '2026-12-23T14:00:00+02:00',
  people: 20,
  ...extra,
});

describe('floor capacity before walk-in', () => {
  it('counts a reserved booking that has not checked in yet', () => {
    const rows = [booking()];
    const view = occupancy(rows, hall, now, now + 60 * 60 * 1000, now);
    expect(view.inside).toBe(0);
    expect(view.bookedAhead).toBe(20);
    expect(view.held).toBe(20);
    expect(view.remaining).toBe(0);
  });

  it('leaves walk-in places free when the booked window does not overlap', () => {
    const at = Date.parse('2026-12-23T13:47:00+02:00');
    const rows = [booking({
      starts_at: '2026-12-23T16:00:00+02:00',
      planned_ends_at: '2026-12-23T17:00:00+02:00',
    })];
    const session = walkInWindow(at, 60);
    const view = occupancy(rows, hall, session.from, session.to, at);
    expect(view.bookedAhead).toBe(20);
    expect(view.held).toBe(0);
    expect(view.remaining).toBe(20);
  });

  it('blocks a walk-in once the session would still be running at 15:01', () => {
    const rows = [booking({
      starts_at: '2026-12-23T15:01:00+02:00',
      planned_ends_at: '2026-12-23T16:01:00+02:00',
    })];
    const early = Date.parse('2026-12-23T13:47:00+02:00');
    const later = Date.parse('2026-12-23T14:02:00+02:00');
    expect(occupancy(rows, hall, early, early + 60 * 60 * 1000, early).remaining).toBe(20);
    expect(occupancy(rows, hall, later, later + 60 * 60 * 1000, later).remaining).toBe(0);
  });

  it('blocks a walk-in that would still be running when the booked guests arrive', () => {
    const rows = [booking({
      starts_at: '2026-12-23T14:00:00+02:00',
      planned_ends_at: '2026-12-23T15:00:00+02:00',
    })];
    const session = walkInWindow(now, 60);
    const view = occupancy(rows, hall, session.from, session.to, now);
    expect(view.remaining).toBe(0);
  });

  it('keeps holding places for guests who are due and have not checked in', () => {
    const rows = [booking({
      starts_at: '2026-12-23T12:00:00+02:00',
      planned_ends_at: '2026-12-23T13:00:00+02:00',
    })];
    expect(holdsWindow(rows[0], now, now + 60 * 60 * 1000, now)).toBe(true);
    expect(occupancy(rows, hall, now, now + 60 * 60 * 1000, now).remaining).toBe(0);
  });

  it('does not let a missed booking from a previous day block today', () => {
    const rows = [booking({
      starts_at: '2026-12-22T12:00:00+02:00',
      planned_ends_at: '2026-12-22T13:00:00+02:00',
    })];
    const view = occupancy(rows, hall, now, now + 60 * 60 * 1000, now);
    expect(view.held).toBe(0);
    expect(view.remaining).toBe(20);
  });

  it('counts pending bookings and people already inside', () => {
    const rows = [
      booking({ id: 'in', status: 'checked_in', people: 4, checked_in_at: '2026-12-23T13:10:00+02:00' }),
      booking({ id: 'wait', status: 'pending', people: 6 }),
    ];
    const view = occupancy(rows, hall, now, now + 60 * 60 * 1000, now);
    expect(view.inside).toBe(4);
    expect(view.bookedAhead).toBe(6);
    expect(view.held).toBe(10);
    expect(view.remaining).toBe(10);
  });

  it('treats a private hire or exclusive court as the whole space', () => {
    expect(heldPeople(booking({ people: 3, slot_people: 20, book_whole: true }), hall)).toBe(20);
    const rows = [booking({ resource_id: 'court', people: 2 })];
    expect(occupancy(rows, court, now, now + 60 * 60 * 1000, now).remaining).toBe(0);
  });
});

describe('places left for a new booking', () => {
  const rows = [booking({
    starts_at: '2026-12-23T16:00:00+02:00',
    planned_ends_at: '2026-12-23T17:00:00+02:00',
  })];
  const at = Date.parse('2026-12-23T14:09:00+02:00');

  it('blocks 16:30 when a 16:00 booking uses every place, and frees 17:00', () => {
    expect(placesAt(rows, hall, '2026-12-23', '16:00', 60, at).remaining).toBe(0);
    expect(placesAt(rows, hall, '2026-12-23', '16:30', 60, at).remaining).toBe(0);
    expect(placesAt(rows, hall, '2026-12-23', '17:00', 60, at).remaining).toBe(20);
  });

  it('blocks a start whose session would still be running at 16:00', () => {
    expect(placesAt(rows, hall, '2026-12-23', '15:00', 60, at).remaining).toBe(20);
    expect(placesAt(rows, hall, '2026-12-23', '15:30', 60, at).remaining).toBe(0);
  });

  it('counts people who are checked in now against a later booking today', () => {
    const inside = [booking({
      id: 'in',
      status: 'checked_in',
      people: 8,
      checked_in_at: '2026-12-23T13:10:00+02:00',
      starts_at: '2026-12-23T13:10:00+02:00',
      planned_ends_at: '2026-12-23T14:10:00+02:00',
    })];
    expect(placesAt(inside, hall, '2026-12-23', '16:00', 60, at).remaining).toBe(12);
    expect(placesAt(inside, hall, '2026-12-23', '16:00', 60, at).inside).toBe(8);
    expect(placesAt(inside, hall, '2026-12-24', '10:00', 60, at).remaining).toBe(20);
  });
});
