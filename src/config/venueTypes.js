export const BUSINESS_FAMILIES = [
  {
    key: 'retail',
    label: 'Retail',
    description: 'Groceries and shops. Stock, cash and installment bills.',
    icon: 'bi-shop',
  },
  {
    key: 'booking',
    label: 'Booking',
    description: 'Venues that sell time on a court, lane, room or play area.',
    icon: 'bi-calendar-week',
  },
];

export const VENUE_TYPES = [
  {
    key: 'play_area',
    label: 'Indoor play area',
    description: 'Soft play, trampoline parks and kids zones',
    icon: 'bi-balloon',
  },
  {
    key: 'sports_courts',
    label: 'Sports courts',
    description: 'Padel, futsal, badminton and tennis',
    icon: 'bi-trophy',
  },
  {
    key: 'party_venue',
    label: 'Party and event rooms',
    description: 'Birthday parties, meeting and event rooms',
    icon: 'bi-gift',
  },
  {
    key: 'gaming',
    label: 'Gaming, VR and bowling',
    description: 'Bowling lanes, VR booths and gaming rooms',
    icon: 'bi-controller',
  },
];

export function venueLabel(key) {
  return VENUE_TYPES.find((venue) => venue.key === key)?.label || '';
}

export function isEventVenue(type) {
  return type === 'play_area' || type === 'party_venue';
}

/** Party rooms and gaming lanes can take a booking deposit. Play areas and sports courts do not. */
export function usesBookingAdvance(type) {
  return type === 'party_venue' || type === 'gaming';
}
