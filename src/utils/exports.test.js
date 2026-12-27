import { defaultRange, exportFilename, rangeProblem } from './exports';

// The service module pulls in axios, which this Jest setup cannot parse.
jest.mock('../services', () => ({ PERMISSIONS: {} }));

describe('export date range', () => {
  it('uses the page filter, else this month so far', () => {
    expect(defaultRange('', '', '2026-12-27')).toEqual({ from: '2026-12-01', to: '2026-12-27' });
    expect(defaultRange('2026-03-05', '2026-03-09', '2026-12-27')).toEqual({ from: '2026-03-05', to: '2026-03-09' });
    expect(defaultRange('', '2026-03-09', '2026-12-27')).toEqual({ from: '2026-03-01', to: '2026-03-09' });
    expect(defaultRange('2026-03-05', '', '2026-12-27')).toEqual({ from: '2026-03-05', to: '2026-12-27' });
  });

  it('accepts up to 366 days and explains anything else', () => {
    expect(rangeProblem('2026-01-01', '2027-01-01')).toBeNull();
    expect(rangeProblem('2026-01-01', '2027-01-02')).toBe('exportRangeTooLong');
    expect(rangeProblem('2026-02-02', '2026-02-01')).toBe('exportRangeOrder');
    expect(rangeProblem('2026-02-02', '')).toBe('exportRangeRequired');
    expect(rangeProblem('', '')).toBe('exportRangeRequired');
    expect(rangeProblem('', '', { optional: true })).toBeNull();
  });

  it('names the file after the range', () => {
    expect(exportFilename('sales', '2026-03-01', '2026-03-31')).toBe('sales_2026-03-01_2026-03-31.csv');
  });
});
