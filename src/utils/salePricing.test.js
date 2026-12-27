import { applyBillTax, taxOnAmount } from './salePricing';

describe('bill tax', () => {
  it('keeps a saved rate unused while tax mode is none', () => {
    const taxed = applyBillTax(20, { taxMode: 'none', taxRate: 15 });
    expect(taxed.taxAmount).toBe(0);
    expect(taxed.grandTotal).toBe(20);
  });

  it('adds exclusive tax after the net bill', () => {
    const taxed = applyBillTax(13.5, { taxMode: 'exclusive', taxRate: 10 });
    expect(taxed.taxAmount).toBe(1.35);
    expect(taxed.grandTotal).toBe(14.85);
  });

  it('extracts inclusive tax without changing the amount due', () => {
    const taxed = applyBillTax(11, { taxMode: 'inclusive', taxRate: 10 });
    expect(taxed.taxAmount).toBe(1);
    expect(taxed.grandTotal).toBe(11);
  });

  it('rounds tax to the cent', () => {
    expect(taxOnAmount(0.3, 10, 'exclusive')).toBe(0.03);
  });
});
