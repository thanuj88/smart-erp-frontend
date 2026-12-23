import { checkinPrintJob } from './checkinTicket';

describe('check-in ticket', () => {
  it('prints the assigned tag', () => {
    const job = checkinPrintJob(
      {
        checkin_code: 'A42',
        resource_name: 'Court 1',
        package_name: '60 minutes',
        customer_name: 'Maya',
        checked_in_at: '2026-12-22T10:00:00.000Z',
      },
      { store: 'Sports Center', label: 'Check-in', guestFallback: 'Walk-in' }
    );
    expect(job.code).toBe('A42');
    expect(job.store).toBe('Sports Center');
    expect(job.guest).toBe('Maya');
  });

  it('skips printing when no tag was issued', () => {
    expect(checkinPrintJob({ id: 'b1' })).toBeNull();
  });
});
