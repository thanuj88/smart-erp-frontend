import { applyPromotionPrice, roundMoney } from './promotions';

function money(value) {
  return roundMoney(Number(value) || 0);
}

function sessionLines(booking, labels) {
  const breakdown = booking?.charge_breakdown;
  if (!breakdown) {
    const charge = money(booking?.charge_preview);
    return [{
      id: 'session',
      name: booking?.package_name || labels.session,
      quantity: 1,
      price: charge,
      total: charge,
      locked: true,
    }];
  }

  const lines = [{
    id: 'session',
    name: booking.package_name || labels.session,
    quantity: 1,
    price: money(breakdown.base_price),
    total: money(breakdown.base_price),
    locked: true,
  }];

  if (Number(breakdown.extra_people) > 0 && money(breakdown.extra_people_amount) > 0) {
    lines.push({
      id: 'extra-people',
      name: labels.extraPeople,
      quantity: Number(breakdown.extra_people),
      price: money(breakdown.extra_people_amount / breakdown.extra_people),
      total: money(breakdown.extra_people_amount),
      locked: true,
    });
  }

  if (Number(breakdown.manual_extensions) > 0 && money(breakdown.manual_amount) > 0) {
    lines.push({
      id: 'extensions',
      name: labels.extensions,
      quantity: Number(breakdown.manual_extensions),
      price: money(breakdown.manual_amount / breakdown.manual_extensions),
      total: money(breakdown.manual_amount),
      locked: true,
    });
  }

  if (Number(breakdown.overtime_blocks) > 0 && money(breakdown.overtime_amount) > 0) {
    lines.push({
      id: 'overtime',
      name: labels.overtime,
      quantity: Number(breakdown.overtime_blocks),
      price: money(breakdown.overtime_amount / breakdown.overtime_blocks),
      total: money(breakdown.overtime_amount),
      locked: true,
    });
  }

  return lines;
}

function stockLines(cart, items, promotions) {
  const byId = new Map((items || []).map((item) => [String(item.id), item]));
  return Object.entries(cart || {})
    .filter(([, quantity]) => Number(quantity) > 0)
    .map(([itemId, quantity]) => {
      const item = byId.get(String(itemId));
      if (!item) return null;
      const qty = Number(quantity);
      const { price } = applyPromotionPrice(item, promotions);
      return {
        id: String(item.id),
        itemId: item.id,
        name: item.name,
        quantity: qty,
        price,
        total: money(qty * price),
        maxQuantity: Number(item.quantity) || qty,
        locked: false,
      };
    })
    .filter(Boolean);
}

export function buildSessionBill(booking, cart, items, promotions, labels) {
  const lines = [...sessionLines(booking, labels), ...stockLines(cart, items, promotions)];
  const total = money(lines.reduce((sum, line) => sum + Number(line.total || 0), 0));
  return { lines, total };
}

export function checkoutLines(cart) {
  return Object.entries(cart || {})
    .filter(([, quantity]) => Number(quantity) > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity: Number(quantity) }));
}
