/** Each setup step is worked out from the shop's own data, so nothing extra is stored. */

function hasOpeningHours(resource) {
  const hours = resource?.opening_hours;
  if (!hours || typeof hours !== 'object') return false;
  return Object.values(hours).some((day) => day && day.open && day.close);
}

function hasPrice(pkg) {
  return [pkg?.base_price, pkg?.extension_price, pkg?.price_per_extra_person].some(
    (value) => Number(value) > 0
  );
}

export function checklistState(resources = [], packages = [], bookings = []) {
  return {
    resources: resources.length > 0,
    hours: resources.some(hasOpeningHours),
    packages: packages.some(hasPrice),
    firstBooking: bookings.length > 0,
  };
}
