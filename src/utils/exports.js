import { PERMISSIONS } from '../services';

/** Must match the backend: who may export what, and the longest range it accepts. */
export const EXPORT_FEATURE = 'export';
export const MAX_RANGE_DAYS = 366;

const REPORTS = [
  PERMISSIONS.REPORTS_VIEW,
  PERMISSIONS.SETTINGS_MANAGE,
  PERMISSIONS.USERS_MANAGE,
  PERMISSIONS.PLATFORM_MANAGE,
];
const DIRECTORY = [
  PERMISSIONS.REPORTS_VIEW,
  PERMISSIONS.USERS_VIEW,
  PERMISSIONS.USERS_MANAGE,
  PERMISSIONS.PLATFORM_MANAGE,
];
const STOCK = [...REPORTS, PERMISSIONS.INVENTORY_VIEW, PERMISSIONS.INVENTORY_MANAGE];

export const EXPORT_PERMISSIONS = {
  sales: REPORTS,
  discounts: REPORTS,
  refunds: REPORTS,
  expenses: REPORTS,
  stock: STOCK,
  customers: DIRECTORY,
  installments: DIRECTORY,
};

export const localDay = (date = new Date()) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

/** The page's date filter if it has one, otherwise this month so far. */
export function defaultRange(from, to, today = localDay()) {
  const end = to || (from && from > today ? from : today);
  return { from: from || `${end.slice(0, 7)}-01`, to: end };
}

/** Returns a translation key for what is wrong with the range, or null. */
export function rangeProblem(from, to, { optional = false } = {}) {
  if (!from && !to && optional) return null;
  if (!from || !to) return 'exportRangeRequired';
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
  if (days < 1) return 'exportRangeOrder';
  if (days > MAX_RANGE_DAYS) return 'exportRangeTooLong';
  return null;
}

export const exportFilename = (type, from, to) =>
  `${type}_${from && to ? `${from}_${to}` : localDay()}.csv`;

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking straight away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
