import { canCheckInBooked, isPastBooking } from './bookingTime';

describe('past booking times', () => {
  const now = new Date('2026-12-25T13:48:00+02:00');

  it('rejects a previous day and a start time that has already passed', () => {
    expect(isPastBooking('2026-12-24', '16:00', now)).toBe(true);
    expect(isPastBooking('2026-12-25', '13:30', now)).toBe(true);
  });

  it('allows a later time today and a future day', () => {
    expect(isPastBooking('2026-12-25', '14:00', now)).toBe(false);
    expect(isPastBooking('2026-12-26', '09:00', now)).toBe(false);
  });
});

describe('booked check-in window', () => {
  const booking = { starts_at: '2026-12-25T15:00:00+02:00' };

  it('opens 30 minutes before the booking time', () => {
    expect(canCheckInBooked(booking, Date.parse('2026-12-25T14:29:00+02:00'))).toBe(false);
    expect(canCheckInBooked(booking, Date.parse('2026-12-25T14:30:00+02:00'))).toBe(true);
    expect(canCheckInBooked(booking, Date.parse('2026-12-25T15:05:00+02:00'))).toBe(true);
  });
});
