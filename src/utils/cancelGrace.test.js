import { cancelChargeRequired, cancelGraceMinutes } from './cancelGrace';

const booking = {
  status: 'checked_in',
  checked_in_at: '2026-12-22T10:00:00.000Z',
};

test('cancel grace defaults to 10 minutes', () => {
  expect(cancelGraceMinutes(null)).toBe(10);
  expect(cancelGraceMinutes({ cancelGraceMinutes: 4 })).toBe(4);
});

test('playing cancel is free before the grace window and charged after', () => {
  expect(cancelChargeRequired(booking, { cancelGraceMinutes: 10 }, Date.parse('2026-12-22T10:09:59.000Z'))).toBe(false);
  expect(cancelChargeRequired(booking, { cancelGraceMinutes: 10 }, Date.parse('2026-12-22T10:10:00.000Z'))).toBe(true);
});
