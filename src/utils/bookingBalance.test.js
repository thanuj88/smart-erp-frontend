import { bookingBalance } from './bookingBalance';

describe('bookingBalance', () => {
  it('subtracts the amount paid in cents', () => {
    expect(bookingBalance(100.1, 33.34)).toBe(66.76);
  });

  it('does not report a negative balance', () => {
    expect(bookingBalance(50, 60)).toBe(0);
  });
});
