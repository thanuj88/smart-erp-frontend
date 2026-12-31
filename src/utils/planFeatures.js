export const PLAN_FEATURE_KEYS = [
  'installments',
  'promotions',
  'expenses',
  'profitReports',
  'activityLog',
  'approvals',
  'accountantRole',
  'eventBookings',
  'bookingStock',
];

/**
 * Missing or empty F1 keys mean the plan allows everything (legacy profiles
 * only listed 'export'). Once any F1 key is present, the list is authoritative.
 */
export function userHasPlanFeature(user, key) {
  if (!key) return true;
  const list = user?.features;
  if (!Array.isArray(list) || list.length === 0) return true;
  const gated = PLAN_FEATURE_KEYS.some((item) => list.includes(item));
  if (!gated) return true;
  return list.includes(key);
}
