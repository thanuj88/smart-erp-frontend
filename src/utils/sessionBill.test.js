import { buildSessionBill, checkoutLines } from './sessionBill';

const labels = {
  session: 'Session',
  extraPeople: 'Extra people',
  extensions: 'Extensions',
  overtime: 'Overtime',
};

describe('session bill', () => {
  it('lists the session charge before any stock items', () => {
    const bill = buildSessionBill(
      {
        package_name: '1 hr',
        charge_preview: 14,
        charge_breakdown: {
          base_price: 10,
          extra_people: 0,
          extra_people_amount: 0,
          manual_extensions: 1,
          manual_amount: 4,
          overtime_blocks: 0,
          overtime_amount: 0,
          charge: 14,
        },
      },
      { sock: 2 },
      [{ id: 'sock', name: 'Socks', selling_price: 3, quantity: 8 }],
      [],
      labels
    );

    expect(bill.lines.map((line) => line.name)).toEqual(['1 hr', 'Extensions', 'Socks']);
    expect(bill.total).toBe(20);
    expect(checkoutLines({ sock: 2, empty: 0 })).toEqual([{ itemId: 'sock', quantity: 2 }]);
  });

  it('falls back to the preview charge when no breakdown is present', () => {
    const bill = buildSessionBill({ package_name: '1 hr', charge_preview: 10 }, {}, [], [], labels);
    expect(bill.lines).toHaveLength(1);
    expect(bill.total).toBe(10);
  });
});
