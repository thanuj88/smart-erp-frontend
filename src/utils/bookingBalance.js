export function bookingBalance(agreedPrice, paidAmount) {
  const toCents = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
  };
  return Math.max(toCents(agreedPrice) - toCents(paidAmount), 0) / 100;
}
