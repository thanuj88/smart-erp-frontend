import { checklistState } from './venueChecklist';

describe('venue setup checklist', () => {
  it('starts with nothing done for an empty shop', () => {
    expect(checklistState([], [], [])).toEqual({
      resources: false,
      hours: false,
      packages: false,
      firstBooking: false,
    });
  });

  it('marks resources, hours and prices done as soon as any input exists', () => {
    const state = checklistState(
      [{ id: 'r1', starter: true, is_active: false, opening_hours: { mon: { open: '16:00', close: '23:57' } } }],
      [{ id: 'p1', starter: true, base_price: 10 }],
      []
    );
    expect(state.resources).toBe(true);
    expect(state.hours).toBe(true);
    expect(state.packages).toBe(true);
    expect(state.firstBooking).toBe(false);
  });

  it('keeps hours and prices open when those fields are still empty', () => {
    const state = checklistState(
      [{ id: 'r1', opening_hours: { mon: null, tue: null } }],
      [{ id: 'p1', starter: true, base_price: 0, extension_price: 0 }],
      []
    );
    expect(state.resources).toBe(true);
    expect(state.hours).toBe(false);
    expect(state.packages).toBe(false);
  });

  it('finishes once a booking exists', () => {
    const state = checklistState(
      [{ id: 'r1', opening_hours: { mon: { open: '09:00', close: '21:00' } } }],
      [{ id: 'p1', base_price: 1500 }],
      [{ id: 'b1' }]
    );
    expect(Object.values(state).every(Boolean)).toBe(true);
  });
});
