import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import CheckinPrintLayer from '../components/CheckinPrintLayer';
import ReceiptPrintLayer from '../components/ReceiptPrintLayer';
import SessionCheckoutModal from '../components/SessionCheckoutModal';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useBusinessName, useTenantSettings } from '../contexts/TenantSettingsContext';
import { bookingService, customerService, itemService, packageService, promotionService, resourceService } from '../services';
import { canCheckInBooked, checkInOpensAt, localDate, timeLabel, toOffsetIso } from '../utils/bookingTime';
import { wallParts } from '../utils/bookingCalendar';
import { occupancy, walkInWindow } from '../utils/floorCapacity';
import { cancelChargeRequired, cancelGraceMinutes } from '../utils/cancelGrace';
import { checkinPrintJob } from '../utils/checkinTicket';
import { checkoutLines } from '../utils/sessionBill';
import { applyPackagePrice } from '../utils/promotions';
import { packageSoldOnResource } from '../utils/packageResources';
import { priceSession } from '../utils/sessionPricing';
import { phoneValidationMessage } from '../utils/phone';
import { useCustomerPhoneMatch } from '../hooks/useCustomerPhoneMatch';
import CustomerPhoneMatch from '../components/CustomerPhoneMatch';

const OPEN = new Set(['pending', 'reserved', 'checked_in']);

function clockLeft(endsAt, now) {
  const ms = Date.parse(endsAt) - now;
  if (!Number.isFinite(ms)) return { overdue: false, label: '--:--' };
  const total = Math.abs(Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return {
    overdue: ms <= 0,
    label: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
  };
}

const ZONE_TONES = 8;

function zoneTone(index) {
  return `zone-tone-${index % ZONE_TONES}`;
}

function sessionCode(booking) {
  return booking.checkin_code || String(booking.id).slice(-4);
}

function bookedStart(booking) {
  const start = wallParts(booking?.starts_at);
  return start ? timeLabel(start.minutes) : '';
}

function cartFromAddOns(addOns) {
  return Object.fromEntries((addOns || []).map((line) => [String(line.item_id), Number(line.quantity) || 0]));
}

function FloorBoard() {
  const { t } = useTranslation();
  const { term, hasModule, hasFeature } = useAuth();
  const { confirm } = useConfirm();
  const { formatMoney, settings } = useTenantSettings();
  const storeName = useBusinessName();
  const sellStock = hasModule('inventory') && hasFeature('bookingStock');
  const peopleWord = term('people').toLowerCase();
  const resourceWord = term('resource').toLowerCase();
  const [resources, setResources] = useState([]);
  const [packages, setPackages] = useState([]);
  const [rows, setRows] = useState([]);
  const [items, setItems] = useState([]);
  const [carts, setCarts] = useState({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [checkInFor, setCheckInFor] = useState(null);
  const [addOnsFor, setAddOnsFor] = useState(null);
  const [checkoutFor, setCheckoutFor] = useState(null);
  const [cancelChargeFor, setCancelChargeFor] = useState(null);
  const [promotions, setPromotions] = useState([]);
  const [printJob, setPrintJob] = useState(null);
  const [receiptJob, setReceiptJob] = useState(null);

  const changeAddOnQuantity = (bookingId, itemId, quantity) => {
    setCarts((prev) => {
      const nextCart = { ...(prev[bookingId] || {}) };
      if (quantity <= 0) delete nextCart[String(itemId)];
      else nextCart[String(itemId)] = quantity;
      return { ...prev, [bookingId]: nextCart };
    });
  };

  const openAddOns = (booking) => {
    setCarts((prev) => ({ ...prev, [booking.id]: cartFromAddOns(booking.add_ons) }));
    setAddOnsFor(booking);
  };

  const printCheckin = (booking) => {
    const job = checkinPrintJob(booking, {
      store: storeName,
      label: t('checkinTicket'),
      guestFallback: t('walkIn'),
    });
    if (job) setPrintJob(job);
  };

  const load = useCallback(async () => {
    try {
      const [resourceRows, packageRows, bookings] = await Promise.all([
        resourceService.list(),
        packageService.list(),
        bookingService.list({
          from: localDate(),
          to: localDate(new Date(Date.now() + 24 * 60 * 60 * 1000)),
        }),
      ]);
      setResources(resourceRows);
      setPackages(packageRows.filter((pkg) => pkg.is_active !== false));
      const today = localDate();
      const openRows = bookings.filter((booking) => {
        if (!OPEN.has(booking.status)) return false;
        if (booking.status === 'checked_in') return true;
        const startDay = wallParts(booking.starts_at)?.date;
        return startDay === today || canCheckInBooked(booking);
      });
      setRows(openRows);
      setCarts((prev) => {
        const next = { ...prev };
        openRows.forEach((booking) => {
          if (next[booking.id] == null) next[booking.id] = cartFromAddOns(booking.add_ons);
        });
        return next;
      });
      if (sellStock) {
        const [stock, promoRows] = await Promise.all([
          itemService.getAvailable().catch(() => []),
          promotionService.getActive().catch(() => []),
        ]);
        setItems(stock);
        setPromotions(promoRows || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || t('sessionsLoadFailed'));
    } finally {
      setReady(true);
    }
  }, [sellStock, t]);

  useEffect(() => {
    load();
    const refresh = setInterval(load, 20000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [load]);

  const act = async (id, work) => {
    setBusyId(id);
    setError('');
    setSuccess('');
    try {
      const result = await work();
      await load();
      return result;
    } catch (err) {
      setError(err.response?.data?.error || err.message || t('bookingSaveFailed'));
      return null;
    } finally {
      setBusyId('');
    }
  };

  const openCheckout = async (booking) => {
    setBusyId(booking.id);
    setError('');
    setSuccess('');
    try {
      const fresh = await bookingService.get(booking.id);
      setCheckoutFor(fresh);
    } catch (err) {
      setError(err.response?.data?.error || t('bookingSaveFailed'));
    } finally {
      setBusyId('');
    }
  };

  const openCancelCharge = async (booking) => {
    const fresh = await bookingService.get(booking.id);
    setCancelChargeFor(fresh);
  };

  const cancelPlaying = async (booking) => {
    const grace = cancelGraceMinutes(settings);
    const charge = cancelChargeRequired(booking, settings, now);
    const ok = await confirm({
      title: t('cancelPlayingTitle'),
      message: charge
        ? t('cancelPlayingCharge', { minutes: grace, amount: formatMoney(booking.charge_preview) })
        : t('cancelPlayingFree', { minutes: grace }),
      confirmLabel: t('cancelPlayingConfirm'),
      cancelLabel: t('Cancel'),
      variant: 'danger',
    });
    if (!ok) return;
    if (!charge) {
      setBusyId(booking.id);
      setError('');
      setSuccess('');
      try {
        await bookingService.cancel(booking.id);
        setSuccess(t('sessionCancelled'));
        await load();
        return;
      } catch (err) {
        if (err.response?.data?.code !== 'CANCEL_PAYMENT_REQUIRED') {
          setError(err.response?.data?.error || t('bookingSaveFailed'));
          return;
        }
      } finally {
        setBusyId('');
      }
    }
    setBusyId(booking.id);
    setError('');
    setSuccess('');
    try {
      await openCancelCharge(booking);
    } catch (err) {
      setError(err.response?.data?.error || t('bookingSaveFailed'));
    } finally {
      setBusyId('');
    }
  };

  const multiArea = resources.length > 1;

  const lanes = useMemo(() => resources.map((resource) => {
    const here = rows.filter((booking) => String(booking.resource_id) === String(resource.id));
    const playing = here.filter((booking) => booking.status === 'checked_in');
    const arriving = here.filter((booking) => booking.status === 'reserved' || booking.status === 'pending');
    const inside = playing.reduce((sum, booking) => sum + (Number(booking.people) || 0), 0);
    const bookedAhead = arriving.reduce((sum, booking) => sum + (Number(booking.people) || 0), 0);
    const heldNow = occupancy(here, resource, now, now + 1, now);
    return { resource, playing, arriving, inside, bookedAhead, heldNow };
  }), [resources, rows, now]);

  if (!ready) return <AdminLoading />;

  return (
    <div className="page-content floor-board">
      <PageHeader
        title={t('checkInBoard')}
        subtitle={t('checkInSubtitle')}
        actions={multiArea ? (
          <button type="button" className="btn btn-success" onClick={() => setCheckInFor({ pick: true })}>
            <i className="bi bi-person-plus me-1" aria-hidden="true" />
            {t('checkIn')}
          </button>
        ) : null}
      />
      <AdminAlerts success={success} error={error} onClearSuccess={() => setSuccess('')} onClearError={() => setError('')} />

      {lanes.length === 0 && <p className="text-muted">{t('noCheckInResources')}</p>}
      {lanes.map(({ resource, playing, arriving, inside, bookedAhead, heldNow }, index) => (
        <section key={resource.id} className={`floor-lane ${zoneTone(index)}`} aria-label={resource.name}>
          <header className="floor-lane-head">
            <div>
              <h2>{resource.name}</h2>
              <p>
                <i className="bi bi-people me-1" aria-hidden="true" />
                {t('childrenInside', {
                  count: inside,
                  capacity: resource.capacity || inside,
                  people: peopleWord,
                })}
              </p>
              {bookedAhead > 0 && (
                <p>
                  {t('bookedAhead', { count: bookedAhead, people: peopleWord })}
                  {heldNow.held > inside ? ` · ${t('placesHeld', { count: heldNow.held, capacity: heldNow.capacity || resource.capacity, people: peopleWord })}` : ''}
                </p>
              )}
            </div>
            {!multiArea && (
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-success" onClick={() => setCheckInFor(resource)}>
                  <i className="bi bi-person-plus me-1" aria-hidden="true" />
                  {t('checkIn')}
                </button>
              </div>
            )}
          </header>
          <div className="floor-cards">
            {playing.map((booking) => {
              const clock = clockLeft(booking.planned_ends_at, now);
              const minutes = booking.extension_minutes || 30;
              return (
                <article key={booking.id} className={`session-card${clock.overdue ? ' is-overdue' : ''}`}>
                  <div className="session-card-top">
                    <span className="session-code-label">{t('checkinTicket')}</span>
                    <span className="session-pill">{clock.overdue ? t('overdue') : t('playing')}</span>
                  </div>
                  <div className="session-card-highlights">
                    <span className="session-code">{sessionCode(booking)}</span>
                    <div className={`session-clock${clock.overdue ? ' is-overdue' : ''}`}>{clock.label}</div>
                  </div>
                  <strong className="session-guest">{booking.customer_name || t('walkIn')}</strong>
                  <p className="session-meta">{booking.package_name} · {formatMoney(booking.charge_preview)}</p>
                  {(booking.add_ons || []).length > 0 && (
                    <ul className="session-addons">
                      {booking.add_ons.map((line) => (
                        <li key={line.item_id}>
                          <span>{line.name} × {line.quantity}</span>
                          <span>{formatMoney((Number(line.unit_price) || 0) * (Number(line.quantity) || 0))}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="session-actions">
                    <button type="button" className="btn btn-outline-success btn-sm" disabled={busyId === booking.id} onClick={() => act(booking.id, () => bookingService.extend(booking.id))}>
                      +{minutes} {t('minutesShort')}
                    </button>
                    {sellStock && (
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => openAddOns(booking)}>
                        {(booking.add_ons || []).length > 0 ? t('editAddOns') : t('addOns')}
                      </button>
                    )}
                    <button type="button" className="btn btn-success btn-sm" disabled={busyId === booking.id} onClick={() => openCheckout(booking)}>
                      {t('checkOut')}
                    </button>
                    <button type="button" className="btn btn-link btn-sm text-danger" disabled={busyId === booking.id} onClick={() => cancelPlaying(booking)}>
                      {t('Cancel')}
                    </button>
                  </div>
                </article>
              );
            })}
            {arriving.map((booking) => {
              const start = bookedStart(booking);
              const ready = canCheckInBooked(booking, now);
              const opens = checkInOpensAt(booking.starts_at);
              const opensLabel = Number.isFinite(opens)
                ? timeLabel(new Date(opens).getHours() * 60 + new Date(opens).getMinutes())
                : '';
              return (
              <article key={booking.id} className="session-card is-arriving">
                <div className="session-card-top">
                  <span className="session-code-label">{t('checkinTicket')}</span>
                  <span className="session-pill is-muted">{t('arriving')}</span>
                </div>
                <div className="session-card-highlights">
                  <span className="session-code">{sessionCode(booking)}</span>
                  {start && (
                    <div className="session-start">
                      <span className="session-code-label">{t('starts')}</span>
                      <div className="session-clock is-start">{start}</div>
                    </div>
                  )}
                </div>
                <strong className="session-guest">{booking.customer_name || t('walkIn')}</strong>
                <p className="session-meta">{booking.package_name} · {booking.people} {peopleWord}</p>
                {!ready && opensLabel && (
                  <p className="session-meta">{t('checkInOpensAt', { time: opensLabel })}</p>
                )}
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={busyId === booking.id || !ready}
                  onClick={() => act(booking.id, async () => {
                    if (!canCheckInBooked(booking)) {
                      throw new Error(t('checkInTooEarly'));
                    }
                    const checked = await bookingService.checkIn(booking.id, toOffsetIso(new Date()));
                    printCheckin(checked);
                    setSuccess(t('walkInStarted', { code: checked.checkin_code || '' }));
                    return checked;
                  })}
                >
                  {t('checkIn')}
                </button>
              </article>
              );
            })}
          </div>
        </section>
      ))}

      {checkInFor && (
        <CheckInModal
          resources={resources}
          initialResource={checkInFor.pick ? null : checkInFor}
          bookings={rows}
          now={now}
          packages={packages}
          promotions={promotions}
          formatMoney={formatMoney}
          countryCode={settings?.countryCode}
          peopleWord={peopleWord}
          resourceWord={resourceWord}
          onClose={() => setCheckInFor(null)}
          onSaved={async (booking) => {
            setCheckInFor(null);
            setSuccess(t('walkInStarted', { code: booking.checkin_code || '' }));
            printCheckin(booking);
            await load();
          }}
          onError={setError}
        />
      )}

      {addOnsFor && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">{(addOnsFor.add_ons || []).length > 0 ? t('editAddOns') : t('addOns')}</h5>
                <button type="button" className="btn-close" onClick={() => setAddOnsFor(null)} aria-label="Close" />
              </div>
              <div className="modal-body">
                {Object.entries(carts[addOnsFor.id] || {})
                  .filter(([, quantity]) => Number(quantity) > 0)
                  .map(([itemId, quantity]) => {
                    const item = items.find((row) => String(row.id) === String(itemId));
                    const saved = (addOnsFor.add_ons || []).find((line) => String(line.item_id) === String(itemId));
                    const name = item?.name || saved?.name || itemId;
                    const count = Number(quantity) || 0;
                    return (
                      <div key={itemId} className="d-flex align-items-center gap-2 border rounded p-2 mb-2">
                        <span className="me-auto">{name}</span>
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm"
                          disabled={count <= 1}
                          aria-label={`${t('editAddOns')}: ${name} -`}
                          onClick={() => changeAddOnQuantity(addOnsFor.id, itemId, count - 1)}
                        >
                          <i className="bi bi-dash" aria-hidden="true" />
                        </button>
                        <span className="text-nowrap">{count}</span>
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm"
                          aria-label={`${t('editAddOns')}: ${name} +`}
                          onClick={() => changeAddOnQuantity(addOnsFor.id, itemId, count + 1)}
                        >
                          <i className="bi bi-plus" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          aria-label={`${t('remove')} ${name}`}
                          title={t('remove')}
                          onClick={() => changeAddOnQuantity(addOnsFor.id, itemId, 0)}
                        >
                          <i className="bi bi-trash" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                {items.length === 0 && <p className="text-muted mb-0">{t('sidePosNeedsStock')}</p>}
                {items.slice(0, 24).map((item) => {
                  const count = carts[addOnsFor.id]?.[item.id] || 0;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`btn btn-sm me-2 mb-2 ${count ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => changeAddOnQuantity(addOnsFor.id, item.id, Number(count) + 1)}
                    >
                      {item.name}{count ? ` × ${count}` : ''}
                    </button>
                  );
                })}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setAddOnsFor(null)}>
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    try {
                      await bookingService.saveAddOns(addOnsFor.id, { lines: checkoutLines(carts[addOnsFor.id] || {}) });
                      setAddOnsFor(null);
                      await load();
                    } catch (err) {
                      setError(err.response?.data?.error || t('bookingSaveFailed'));
                    }
                  }}
                >
                  {t('save')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {checkoutFor && (
        <SessionCheckoutModal
          booking={checkoutFor}
          cart={carts[checkoutFor.id] || {}}
          items={items}
          promotions={promotions}
          sellStock={sellStock}
          onCartChange={(next) => setCarts((prev) => ({ ...prev, [checkoutFor.id]: next }))}
          onClose={async () => {
            if (sellStock) {
              try {
                await bookingService.saveAddOns(checkoutFor.id, { lines: checkoutLines(carts[checkoutFor.id] || {}) });
                await load();
              } catch (err) {
                setError(err.response?.data?.error || t('bookingSaveFailed'));
              }
            }
            setCheckoutFor(null);
          }}
          onPaid={async (result, receipt) => {
            setCheckoutFor(null);
            setCarts((prev) => ({ ...prev, [checkoutFor.id]: {} }));
            setSuccess(t('sessionCheckedOut', { order: result.order_number, total: formatMoney(result.sale?.total ?? checkoutFor.charge_preview) }));
            setReceiptJob(receipt);
            await load();
          }}
        />
      )}

      {cancelChargeFor && (
        <SessionCheckoutModal
          booking={cancelChargeFor}
          cart={carts[cancelChargeFor.id] || {}}
          items={items}
          promotions={promotions}
          sellStock={sellStock}
          settle={(id, payload) => bookingService.cancel(id, payload)}
          onCartChange={(next) => setCarts((prev) => ({ ...prev, [cancelChargeFor.id]: next }))}
          onClose={async () => {
            if (sellStock) {
              try {
                await bookingService.saveAddOns(cancelChargeFor.id, { lines: checkoutLines(carts[cancelChargeFor.id] || {}) });
                await load();
              } catch (err) {
                setError(err.response?.data?.error || t('bookingSaveFailed'));
              }
            }
            setCancelChargeFor(null);
          }}
          onPaid={async (result, receipt) => {
            setCancelChargeFor(null);
            setCarts((prev) => ({ ...prev, [cancelChargeFor.id]: {} }));
            setSuccess(t('sessionCancelledCharged', { order: result.order_number, total: formatMoney(result.sale?.total ?? cancelChargeFor.charge_preview) }));
            setReceiptJob(receipt);
            await load();
          }}
        />
      )}

      <CheckinPrintLayer job={printJob} onDone={() => setPrintJob(null)} />
      <ReceiptPrintLayer job={receiptJob} onDone={() => setReceiptJob(null)} />
    </div>
  );
}

function CheckInModal({ resources, initialResource, bookings, now, packages, promotions, formatMoney, countryCode, peopleWord, resourceWord, onClose, onSaved, onError }) {
  const { t } = useTranslation();
  const pickArea = resources.length > 1;
  const [resourceId, setResourceId] = useState(
    initialResource ? String(initialResource.id) : (resources.length === 1 ? String(resources[0].id) : '')
  );
  const resource = resources.find((item) => String(item.id) === resourceId) || null;
  const offered = resource
    ? packages.filter((pkg) => packageSoldOnResource(pkg, resource.id, resources))
    : [];
  const [packageId, setPackageId] = useState(offered[0] ? String(offered[0].id) : '');
  const [people, setPeople] = useState('1');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [addCustomer, setAddCustomer] = useState(false);
  const [answers, setAnswers] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const phoneMatch = useCustomerPhoneMatch(guestPhone, true);
  const alreadyCustomer = phoneMatch.status === 'matched';
  const hasCustomerDetails = Boolean(guestName.trim() && guestPhone.trim());
  const matchedName = alreadyCustomer
    ? String(phoneMatch.customer?.name || '').trim()
    : '';
  const nameLocked = Boolean(matchedName);
  const selected = offered.find((pkg) => String(pkg.id) === packageId);
  const selectedPrice = selected ? applyPackagePrice(selected.base_price, selected.id, promotions) : null;
  const priceFactor = selectedPrice?.listPrice > 0 ? selectedPrice.price / selectedPrice.listPrice : 1;
  const quote = selected
    ? priceSession({
        basePrice: selectedPrice.price,
        people: Number(people) || 1,
        includedPeople: selected.included_people,
        pricePerExtraPerson: (Number(selected.price_per_extra_person) || 0) * priceFactor,
      })
    : null;
  const questions = selected?.questions || [];
  const saveAsCustomer = addCustomer || hasCustomerDetails;
  const session = walkInWindow(now, selected?.base_minutes || 60);
  const places = resource ? occupancy(bookings, resource, session.from, session.to, now) : { remaining: 0, capacity: 0 };
  const requested = selected?.book_whole ? (places.capacity || Number(people) || 1) : Number(people);
  const blocked = Boolean(resource) && (places.remaining < 1 || requested > places.remaining);

  useEffect(() => {
    if (phoneMatch.customer?.name) {
      setGuestName(phoneMatch.customer.name);
    }
  }, [phoneMatch.customer]);

  useEffect(() => {
    if (alreadyCustomer) setAddCustomer(false);
  }, [alreadyCustomer]);

  const chooseResource = (next) => {
    const nextId = String(next.id);
    if (nextId === resourceId) return;
    const nextPackages = packages.filter((pkg) => packageSoldOnResource(pkg, next.id, resources));
    setResourceId(nextId);
    setPackageId(nextPackages[0] ? String(nextPackages[0].id) : '');
    setAnswers({});
    setFormError('');
  };

  const save = async (event) => {
    event.preventDefault();
    if (!resource) {
      setFormError(t('chooseCheckInArea', { resource: resourceWord }));
      return;
    }
    if (blocked) {
      setFormError(t('walkInHeld', { count: places.remaining, people: peopleWord }));
      return;
    }
    if (saveAsCustomer) {
      if (!guestName.trim()) {
        setFormError(t('guestNameRequired'));
        return;
      }
      const phoneError = phoneValidationMessage(guestPhone, countryCode);
      if (phoneError) {
        setFormError(phoneError);
        return;
      }
    }
    setSaving(true);
    setFormError('');
    try {
      const booking = await bookingService.create({
        resource_id: resource.id,
        package_id: packageId,
        people: Number(people),
        customer_name: guestName.trim() || null,
        customer_phone: guestPhone.trim() || null,
        add_customer: saveAsCustomer,
        answers,
        starts_at: toOffsetIso(new Date()),
        walk_in: true,
      });
      await onSaved(booking);
    } catch (err) {
      const message = err.response?.data?.error || t('bookingSaveFailed');
      setFormError(message);
      onError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal show d-block checkin-modal-backdrop" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className={`modal-dialog checkin-modal-dialog${questions.length ? ' has-questions' : ''}`}>
        <form className="modal-content" onSubmit={save}>
          <div className="modal-header">
            <h5 className="modal-title">{resource ? `${t('checkIn')} · ${resource.name}` : t('checkIn')}</h5>
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close" />
          </div>
          <div className="modal-body checkin-modal-body">
            {formError && <div className="alert alert-danger py-2">{formError}</div>}
            {pickArea && (
              <div className="checkin-zone-pick">
                <p className="form-label mb-2">{t('chooseCheckInArea', { resource: resourceWord })}</p>
                <div
                  className="checkin-zone-grid"
                  role="listbox"
                  aria-label={t('chooseCheckInArea', { resource: resourceWord })}
                  style={{ '--zone-count': resources.length }}
                >
                  {resources.map((item, index) => {
                    const here = bookings.filter((booking) => String(booking.resource_id) === String(item.id) && booking.status === 'checked_in');
                    const inside = here.reduce((sum, booking) => sum + (Number(booking.people) || 0), 0);
                    const selectedArea = String(item.id) === resourceId;
                    return (
                      <button
                        type="button"
                        key={item.id}
                        role="option"
                        aria-selected={selectedArea}
                        className={`checkin-zone-card ${zoneTone(index)}${selectedArea ? ' is-selected' : ''}`}
                        onClick={() => chooseResource(item)}
                      >
                        <strong>{item.name}</strong>
                        <span>{inside}/{item.capacity || inside}</span>
                      </button>
                    );
                  })}
                </div>
                {resource && !offered.length && <p className="text-muted mb-0 mt-2">{t('noPackages')}</p>}
                {resource && offered.length > 0 && (
                  <p className={`small mb-0 mt-2 ${blocked ? 'text-danger' : 'text-muted'}`}>
                    {t('walkInPlacesLeft', {
                      count: places.remaining,
                      capacity: places.capacity || resource.capacity,
                      people: peopleWord,
                    })}
                  </p>
                )}
              </div>
            )}
            {!pickArea && resource && !offered.length && <p className="text-muted">{t('noPackages')}</p>}
            {!pickArea && resource && offered.length > 0 && (
              <p className={`small ${blocked ? 'text-danger' : 'text-muted'}`}>
                {t('walkInPlacesLeft', {
                  count: places.remaining,
                  capacity: places.capacity || resource.capacity,
                  people: peopleWord,
                })}
              </p>
            )}
            <div className={`checkin-modal-fields${questions.length ? ' has-questions' : ''}`}>
              <div className="checkin-modal-main">
                <label className="form-label" htmlFor="floor-package">{t('package')}</label>
                <select id="floor-package" className="form-select mb-2" value={packageId} onChange={(e) => { setPackageId(e.target.value); setAnswers({}); }} required disabled={!resource}>
                  {offered.map((pkg) => {
                    const priced = applyPackagePrice(pkg.base_price, pkg.id, promotions);
                    const priceLabel = priced.promotion
                      ? `${formatMoney(priced.price)} (${Number(priced.promotion.percent)}% off)`
                      : formatMoney(pkg.base_price);
                    return <option key={pkg.id} value={pkg.id}>{pkg.name} · {priceLabel}</option>;
                  })}
                </select>
                {selected?.book_whole && <p className="small text-muted">{t('bookWholeHelp')}</p>}
                <label className="form-label" htmlFor="floor-people">{t('people')}</label>
                <input id="floor-people" type="number" min="1" max={resource ? Math.max(1, places.remaining) : undefined} className="form-control mb-2" value={people} onChange={(e) => setPeople(e.target.value)} required />
                {quote && <p className="small text-muted mb-2">{t('charge')} {formatMoney(quote.charge)}</p>}
                <label className="form-label" htmlFor="floor-guest">{t('guestName')}{addCustomer ? ' *' : ''}</label>
                <input
                  id="floor-guest"
                  className={`form-control mb-2${nameLocked ? ' bg-light' : ''}`}
                  value={nameLocked ? matchedName : guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  required={addCustomer}
                  readOnly={nameLocked}
                />
                <label className="form-label" htmlFor="floor-phone">{t('phone')}{addCustomer ? ' *' : ''}</label>
                <input
                  id="floor-phone"
                  type="tel"
                  className="form-control"
                  inputMode="tel"
                  autoComplete="tel"
                  pattern="[+]?[0-9]*"
                  placeholder={t('phoneLocalPlaceholder')}
                  value={guestPhone}
                  required={addCustomer}
                  onChange={(e) => setGuestPhone(e.target.value.replace(/[^0-9+]/g, '').replace(/(?!^)\+/g, ''))}
                  onBlur={async (e) => {
                    const phone = e.target.value.trim();
                    if (!phone) return;
                    try {
                      const customer = await customerService.lookupByPhone(phone);
                      if (customer?.name) setGuestName((prev) => prev.trim() || customer.name);
                    } catch {
                      /* Walk-in check-in can continue without a saved customer. */
                    }
                  }}
                />
                <CustomerPhoneMatch
                  status={phoneMatch.status}
                  customer={phoneMatch.customer}
                  showNew={addCustomer || (hasCustomerDetails && phoneMatch.status === 'none')}
                />
              </div>
              {questions.length > 0 && (
                <div className="checkin-modal-questions">
                  {questions.map((question) => (
                    <div key={question.id}>
                      <label className="form-label" htmlFor={`floor-q-${question.id}`}>{question.label}{question.required ? ' *' : ''}</label>
                      <input
                        id={`floor-q-${question.id}`}
                        type={question.type === 'number' ? 'number' : question.type === 'date' ? 'date' : 'text'}
                        min={question.type === 'number' ? '0' : undefined}
                        className="form-control mb-2"
                        value={answers[question.id] || ''}
                        required={question.required}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className={`btn me-auto ${
                alreadyCustomer || phoneMatch.status === 'loading'
                  ? 'btn-outline-secondary'
                  : addCustomer
                    ? 'btn-primary'
                    : 'btn-outline-primary'
              }`}
              aria-pressed={addCustomer}
              disabled={alreadyCustomer || phoneMatch.status === 'loading'}
              title={alreadyCustomer ? t('addCustomerAlready') : t('addCustomerHelp')}
              onClick={() => {
                setAddCustomer((on) => !on);
                setFormError('');
              }}
            >
              {t('addCustomer')}
            </button>
            <button type="button" className="btn btn-outline-secondary" onClick={onClose}>{t('Cancel')}</button>
            <button type="submit" className="btn btn-success" disabled={saving || !resource || !packageId || blocked}>{t('checkIn')}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default FloorBoard;
