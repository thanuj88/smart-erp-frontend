import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useBusinessName, useCurrency } from '../contexts/TenantSettingsContext';
import { bookingService } from '../services';
import { newIdempotencyKey } from '../utils/bookingTime';
import {
  billToReceiptItems,
  getReceiptPaperSize,
  mergeReceipt,
  receiptPrintPageSize,
} from '../utils/receipt';
import { applyPromotionPrice } from '../utils/promotions';
import { buildSessionBill, checkoutLines } from '../utils/sessionBill';
import { applyBillTax } from '../utils/salePricing';

function cartQty(cart, itemId) {
  return Number(cart?.[itemId] ?? cart?.[String(itemId)] ?? 0) || 0;
}

function SessionCheckoutModal({ booking, cart, items, promotions, sellStock, onCartChange, onClose, onPaid, settle }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const { formatMoney, currency, settings } = useCurrency();
  const storeName = useBusinessName();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [checkoutKey] = useState(() => newIdempotencyKey());

  const labels = useMemo(() => ({
    session: t('package'),
    extraPeople: t('extraPeople'),
    extensions: t('sessionExtensions'),
    overtime: t('overtime'),
  }), [t]);

  const bill = useMemo(
    () => buildSessionBill(booking, cart, items, promotions, labels),
    [booking, cart, items, promotions, labels]
  );
  const taxed = useMemo(() => applyBillTax(bill.total, settings), [bill.total, settings]);

  const changeQty = (line, next) => {
    if (line.locked) return;
    const quantity = Math.max(0, Math.min(Number(line.maxQuantity) || next, next));
    onCartChange({ ...cart, [line.itemId]: quantity });
  };

  const addProduct = (item) => {
    const current = cartQty(cart, item.id);
    const max = Number(item.quantity) || 0;
    if (current >= max) {
      setError(t('posStockLimit'));
      return;
    }
    setError('');
    onCartChange({ ...cart, [item.id]: current + 1 });
  };

  const products = (items || []).filter((item) => {
    if ((Number(item.quantity) || 0) <= 0) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return String(item.name || '').toLowerCase().includes(query)
      || String(item.barcode || '').toLowerCase().includes(query);
  });

  const pay = async () => {
    const ok = await confirm({
      title: t('posConfirmSale'),
      message: t('posConfirmSaleMessage'),
      confirmLabel: t('posProcessPayment'),
      cancelLabel: t('Cancel'),
      variant: 'primary',
    });
    if (!ok) return;

    setPaying(true);
    setError('');
    try {
      const paySession = settle || ((id, payload) => bookingService.checkout(id, payload));
      const result = await paySession(booking.id, {
        idempotencyKey: checkoutKey,
        lines: checkoutLines(cart),
      });
      const bookedTotal = result?.sale?.total ?? result?.total ?? taxed.grandTotal;
      const bookedTax = result?.sale?.charges?.taxAmount ?? result?.charges?.taxAmount ?? taxed.taxAmount;
      const template = mergeReceipt(settings?.receipt, settings?.receiptFooter);
      const paper = getReceiptPaperSize(template.paperSize);
      await onPaid(result, {
        pageSize: receiptPrintPageSize(paper),
        preview: {
          businessName: storeName,
          currency,
          taxRate: taxed.taxRate,
          taxIncluded: taxed.taxMode === 'inclusive',
          receipt: template,
          items: billToReceiptItems(bill.lines, currency),
          cashierName: user?.full_name || user?.fullName || user?.username || 'CASHIER',
          saleNumber: String(result.order_number || '').replace(/^#/, '') || `S${Date.now()}`,
          soldAt: new Date().toISOString(),
          subtotal: bill.total,
          tax: bookedTax,
          total: bookedTotal,
          tendered: bookedTotal,
          change: 0,
          tenderedLabel: 'Tendered Cash',
          extraTotalLines: [],
          adjustmentLines: [],
          showChange: true,
        },
      });
    } catch (err) {
      setError(err.response?.data?.error || t('posSaleFailed'));
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className={`modal-dialog${sellStock ? ' modal-lg' : ''}`}>
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">{t('sessionBill')}</h5>
            <button type="button" className="btn-close" onClick={onClose} disabled={paying} aria-label="Close" />
          </div>
          <div className="modal-body">
            {error && <div className="alert alert-danger py-2">{error}</div>}
            <p className="mb-3">
              <strong>{booking.customer_name || t('walkIn')}</strong>
              <span className="text-muted"> · {t('checkinCode', { code: booking.checkin_code || String(booking.id).slice(-4) })}</span>
            </p>
            <div className="session-bill">
              {bill.lines.map((line) => (
                <div key={line.id} className="session-bill-line">
                  <div>
                    <div>{line.name}</div>
                    <div className="text-muted small">{line.quantity} × {formatMoney(line.price)}</div>
                  </div>
                  {!line.locked && (
                    <div className="session-bill-qty">
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => changeQty(line, line.quantity - 1)} disabled={paying}>−</button>
                      <span>{line.quantity}</span>
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => changeQty(line, line.quantity + 1)} disabled={paying}>+</button>
                    </div>
                  )}
                  <strong>{formatMoney(line.total)}</strong>
                </div>
              ))}
              {taxed.taxAmount > 0 ? (
                <div className="session-bill-total">
                  <span>{taxed.taxMode === 'inclusive' ? t('taxIncluded') : t('tax')}</span>
                  <strong>{formatMoney(taxed.taxAmount)}</strong>
                </div>
              ) : null}
              <div className="session-bill-total">
                <span>{t('total')}</span>
                <strong>{formatMoney(taxed.grandTotal)}</strong>
              </div>
            </div>
            {sellStock && (
              <div className="session-bill-products">
                <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                  <strong>{t('addProductsToBill')}</strong>
                  <input
                    className="form-control form-control-sm session-bill-search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Search Product')}
                    aria-label={t('Search Product')}
                    disabled={paying}
                  />
                </div>
                {products.length === 0 ? (
                  <p className="text-muted mb-0">{items.length ? t('tryAdjustSearch') : t('sidePosNeedsStock')}</p>
                ) : (
                  <div className="session-bill-product-list">
                    {products.map((item) => {
                      const count = cartQty(cart, item.id);
                      const { price } = applyPromotionPrice(item, promotions);
                      const soldOut = count >= (Number(item.quantity) || 0);
                      return (
                        <button
                          type="button"
                          key={item.id}
                          className={`session-bill-product${count ? ' is-added' : ''}`}
                          onClick={() => addProduct(item)}
                          disabled={paying || soldOut}
                        >
                          <span>{item.name}{count ? ` × ${count}` : ''}</span>
                          <span>{formatMoney(price)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={paying}>{t('Cancel')}</button>
            <button type="button" className="btn btn-success" onClick={pay} disabled={paying}>
              {paying ? t('posProcessing') : t('posCompleteSale')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SessionCheckoutModal;
