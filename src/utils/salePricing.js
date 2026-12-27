import { roundMoney } from './promotions';

const TAX_MODES = ['none', 'inclusive', 'exclusive'];

export function normalizeTaxMode(value) {
  const mode = String(value || 'none').trim().toLowerCase();
  return TAX_MODES.includes(mode) ? mode : 'none';
}

export function normalizeTaxRate(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, 100);
}

export function taxOnAmount(amount, taxRate, taxMode) {
  const mode = normalizeTaxMode(taxMode);
  const rate = normalizeTaxRate(taxRate);
  const base = roundMoney(amount);
  if (mode === 'none' || rate <= 0 || base === 0) return 0;
  if (mode === 'inclusive') return roundMoney((base * rate) / (100 + rate));
  return roundMoney((base * rate) / 100);
}

/** Apply store tax to a bill total that already includes shipping and discount. */
export function applyBillTax(netTotal, settings = {}) {
  const taxMode = normalizeTaxMode(settings.taxMode ?? settings.tax_mode);
  const taxRate = taxMode === 'none' ? 0 : normalizeTaxRate(settings.taxRate ?? settings.tax_rate);
  const net = roundMoney(Math.max(0, Number(netTotal) || 0));
  const taxAmount = taxOnAmount(net, taxRate, taxMode);
  const grandTotal = taxMode === 'exclusive' ? roundMoney(net + taxAmount) : net;
  return { taxMode, taxRate, taxAmount, netTotal: net, grandTotal };
}

export function saleTaxFromLines(sales = []) {
  return roundMoney((sales || []).reduce((sum, sale) => sum + (Number(sale.tax_amount) || 0), 0));
}
