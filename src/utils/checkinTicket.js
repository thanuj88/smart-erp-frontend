export function checkinPrintJob(booking, { store, label, guestFallback } = {}) {
  if (!booking?.checkin_code) return null;
  const when = booking.checked_in_at || booking.starts_at;
  return {
    code: booking.checkin_code,
    store: store || '',
    label: label || 'Check-in',
    resource: booking.resource_name || '',
    packageName: booking.package_name || '',
    guest: booking.customer_name || guestFallback || '',
    when: when ? new Date(when).toLocaleString() : '',
  };
}
