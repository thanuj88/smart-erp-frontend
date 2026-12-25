import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { bookingService, itemService } from '../services';
import { useAuth } from '../contexts/AuthContext';
import { useTenantSettings } from '../contexts/TenantSettingsContext';
import { canCheckInBooked, localDate, newIdempotencyKey, timeLabel, toOffsetIso } from '../utils/bookingTime';
import { wallParts } from '../utils/bookingCalendar';

const OPEN = new Set(['reserved', 'checked_in']);

function SessionTill() {
  const { t } = useTranslation();
  const { hasModule } = useAuth();
  const { formatMoney } = useTenantSettings();
  const sellStock = hasModule('inventory');
  const [rows, setRows] = useState([]);
  const [items, setItems] = useState([]);
  const [cart, setCart] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState('');
  const [pinFor, setPinFor] = useState(null);
  const [pin, setPin] = useState('');

  const load = useCallback(async () => {
    try {
      const bookings = await bookingService.list(localDate());
      setRows(bookings.filter((booking) => OPEN.has(booking.status)));
      if (sellStock) {
        const stock = await itemService.getAvailable().catch(() => []);
        setItems(stock);
      }
    } catch (err) {
      setError(err.response?.data?.error || t('sessionsLoadFailed'));
    }
  }, [sellStock, t]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (id, work) => {
    setBusyId(id);
    setError('');
    setSuccess('');
    try {
      await work();
      await load();
    } catch (err) {
      const clash = err.response?.data?.booking;
      setError(clash ? t('slotTaken', { name: clash.customer_name || t('anotherBooking') }) : (err.response?.data?.error || t('bookingSaveFailed')));
    } finally {
      setBusyId('');
    }
  };

  const checkout = (booking) => act(booking.id, async () => {
    const lines = Object.entries(cart)
      .filter(([, quantity]) => quantity > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
    const result = await bookingService.checkout(booking.id, {
      idempotencyKey: newIdempotencyKey(),
      lines,
    });
    setCart({});
    setSuccess(t('sessionCheckedOut', { order: result.order_number, total: formatMoney(result.sale?.total ?? booking.charge_preview) }));
  });

  const removeOvertime = async (event) => {
    event.preventDefault();
    const booking = pinFor;
    setPinFor(null);
    await act(booking.id, () => bookingService.removeExtension(booking.id, pin));
    setPin('');
  };

  return (
    <div className="container-fluid py-3 session-till">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h4 mb-0">{t('liveSessions')}</h1>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={load}>{t('refresh')}</button>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      {rows.length === 0 && <p className="text-muted">{t('noLiveSessions')}</p>}
      <div className="row g-3">
        {rows.map((booking) => {
          const minutes = booking.extension_minutes || 30;
          const autos = (booking.extensions || []).filter((entry) => entry.auto);
          return (
            <div className="col-md-6 col-xl-4" key={booking.id}>
              <div className={`card h-100 ${booking.badge === 'overdue' ? 'border-danger' : ''}`}>
                <div className="card-body">
                  <div className="d-flex justify-content-between">
                    <strong>{booking.resource_name}</strong>
                    {booking.badge === 'ending_soon' && <span className="badge bg-warning text-dark">{t('endingSoon')}</span>}
                    {booking.badge === 'overdue' && <span className="badge bg-danger">{t('overdue')}</span>}
                    {(booking.status === 'reserved' || booking.status === 'pending') && <span className="badge bg-secondary">{booking.status === 'pending' ? t('pendingStatus') : t('reserved')}</span>}
                  </div>
                  <div>{booking.customer_name || t('walkIn')}</div>
                  <div className="text-muted small">
                    {(booking.status === 'reserved' || booking.status === 'pending') && wallParts(booking.starts_at)
                      ? `${t('starts')} ${timeLabel(wallParts(booking.starts_at).minutes)} · `
                      : ''}
                    {booking.package_name} · {booking.people} {t('people')}
                  </div>
                  {booking.status === 'checked_in' && (
                    <div className="my-2">
                      <div className="fs-4">{booking.remaining_minutes > 0 ? t('minutesLeft', { count: booking.remaining_minutes }) : t('overdue')}</div>
                      <div>{t('charge')} {formatMoney(booking.charge_preview)}</div>
                      {autos.length > 0 && (
                        <div className="small">{t('autoExtensions', { count: autos.length })}</div>
                      )}
                    </div>
                  )}
                  <div className="d-flex flex-wrap gap-2 mt-2">
                    {(booking.status === 'reserved' || booking.status === 'pending') && (
                      <button type="button" className="btn btn-primary btn-sm" disabled={busyId === booking.id || !canCheckInBooked(booking)} onClick={() => act(booking.id, () => bookingService.checkIn(booking.id, toOffsetIso(new Date())))}>
                        {t('checkIn')}
                      </button>
                    )}
                    {booking.status === 'checked_in' && (
                      <button type="button" className="btn btn-outline-primary btn-sm" disabled={busyId === booking.id} onClick={() => act(booking.id, () => bookingService.extend(booking.id))}>
                        {t('extendMinutes', { count: minutes })}
                      </button>
                    )}
                    {booking.status === 'checked_in' && autos.length > 0 && (
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { setPinFor(booking); setPin(''); }}>
                        {t('removeOvertime')}
                      </button>
                    )}
                    {booking.status === 'checked_in' && (
                      <button type="button" className="btn btn-success btn-sm" disabled={busyId === booking.id} onClick={() => checkout(booking)}>
                        {t('checkOut')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {sellStock && items.length > 0 && (
        <div className="card mt-4">
          <div className="card-body">
            <h2 className="h6">{t('addStockToBill')}</h2>
            <div className="d-flex flex-wrap gap-2">
              {items.slice(0, 24).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`btn btn-sm ${cart[item.id] ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setCart((prev) => ({ ...prev, [item.id]: (prev[item.id] || 0) + 1 }))}
                >
                  {item.name}{cart[item.id] ? ` × ${cart[item.id]}` : ''}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {pinFor && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-sm">
            <form className="modal-content" onSubmit={removeOvertime}>
              <div className="modal-header">
                <h5 className="modal-title">{t('removeOvertime')}</h5>
                <button type="button" className="btn-close" onClick={() => setPinFor(null)} aria-label="Close"></button>
              </div>
              <div className="modal-body">
                <label className="form-label" htmlFor="manager-pin">{t('managerPin')}</label>
                <input id="manager-pin" className="form-control" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} required />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setPinFor(null)}>{t('Cancel')}</button>
                <button type="submit" className="btn btn-primary">{t('confirm')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SessionTill;
