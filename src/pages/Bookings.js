import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import BookingCalendar from '../components/BookingCalendar';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useBusinessName, useTenantSettings } from '../contexts/TenantSettingsContext';
import { bookingService, customerService, packageService, resourceService } from '../services';
import { isEventVenue, usesBookingAdvance } from '../config/venueTypes';
import { isPastBooking, localDate, timeLabel, toOffsetIso, weekdayKey } from '../utils/bookingTime';
import { visibleBounds, wallParts } from '../utils/bookingCalendar';
import { bookingBalance } from '../utils/bookingBalance';
import { placesAt } from '../utils/floorCapacity';
import { phoneValidationMessage } from '../utils/phone';
import { useCustomerPhoneMatch } from '../hooks/useCustomerPhoneMatch';
import CustomerPhoneMatch from '../components/CustomerPhoneMatch';
import ReceiptPrintLayer from '../components/ReceiptPrintLayer';
import { getReceiptPaperSize, mergeReceipt, receiptPrintPageSize } from '../utils/receipt';

const WAITING = new Set(['pending', 'reserved']);

function paymentRequestKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function moneyValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(2) : '';
}

function requiredAdvance(price, percent) {
  const cents = Math.round((Number(price) || 0) * 100);
  const share = Number(percent);
  if (cents <= 0 || !Number.isFinite(share) || share <= 0) return 0;
  return Math.ceil((cents * share) / 100) / 100;
}

function durationHours(pkg) {
  const minutes = Number(pkg?.base_minutes) || 0;
  return minutes ? String(minutes / 60) : '';
}

function resourcesForPackage(pkg, resources) {
  const linked = (pkg?.resource_ids || []).map(String);
  if (!linked.length) return resources;
  const matched = resources.filter((resource) => linked.includes(String(resource.id)));
  return matched.length ? matched : resources;
}

function startTimesFor(resource, date, durationMinutes, now = new Date()) {
  if (!resource || !date) return [];
  const hours = resource.opening_hours?.[weekdayKey(date)];
  if (!hours?.open || !hours?.close) return [];
  const [openH, openM] = hours.open.split(':').map(Number);
  const [closeH, closeM] = hours.close.split(':').map(Number);
  const open = openH * 60 + openM;
  const close = closeH * 60 + closeM;
  const duration = Math.max(30, Number(durationMinutes) || 60);
  const times = [];
  for (let minutes = open; minutes + duration <= close; minutes += 30) {
    const label = timeLabel(minutes);
    if (!isPastBooking(date, label, now)) times.push(label);
  }
  return times;
}

function emptyForm(packages, resources, date, minutes, collectAdvance) {
  const pkg = packages[0];
  const linked = resourcesForPackage(pkg, resources);
  const resource = linked[0] || resources[0];
  const price = Number(pkg?.base_price) || 0;
  const percent = collectAdvance && Number.isFinite(Number(pkg?.advance_percent))
    ? Number(pkg.advance_percent)
    : collectAdvance ? 25 : 0;
  const today = localDate();
  const bookingDate = date && date >= today ? date : today;
  const start = Number.isFinite(minutes) ? timeLabel(minutes - (minutes % 30)) : '';
  return {
    customer_name: '',
    customer_phone: '',
    customer_id: '',
    child_name: '',
    package_id: pkg ? String(pkg.id) : '',
    resource_id: resource ? String(resource.id) : '',
    date: bookingDate,
    start_time: start && !isPastBooking(bookingDate, start) ? start : '',
    child_count: '10',
    adult_count: '10',
    players: String(pkg?.included_people || 1),
    agreed_price: moneyValue(price),
    advance_paid: collectAdvance ? moneyValue(requiredAdvance(price, percent)) : '0.00',
    advance_method: 'cash',
    status: collectAdvance ? 'pending' : 'confirmed',
    exclusive: pkg?.book_whole === true,
    notes: '',
    answers: {},
  };
}

function Bookings() {
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const { term, user } = useAuth();
  const eventVenue = isEventVenue(user?.venueProfile?.type);
  const collectAdvance = usesBookingAdvance(user?.venueProfile?.type);
  const { formatMoney, symbol, settings, currency } = useTenantSettings();
  const storeName = useBusinessName();
  const [view, setView] = useState('week');
  const [anchor, setAnchor] = useState(localDate());
  const [resources, setResources] = useState([]);
  const [packages, setPackages] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selected, setSelected] = useState(null);
  const [selectedReceiptNumbers, setSelectedReceiptNumbers] = useState([]);
  const [receiptRefresh, setReceiptRefresh] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [addCustomer, setAddCustomer] = useState(false);
  const [receiptJob, setReceiptJob] = useState(null);
  const phoneMatch = useCustomerPhoneMatch(form?.customer_phone, showModal);
  const alreadyCustomer = phoneMatch.status === 'matched';
  const matchedName = alreadyCustomer
    ? String(phoneMatch.customer?.name || '').trim()
    : '';
  const nameLocked = Boolean(matchedName);
  const [dayBookings, setDayBookings] = useState([]);
  const bounds = useMemo(() => visibleBounds(anchor, view), [anchor, view]);

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const [resourceRows, packageRows] = await Promise.all([
          resourceService.list(),
          packageService.list(),
        ]);
        if (cancel) return;
        setResources(resourceRows);
        setPackages(packageRows.filter((pkg) => pkg.is_active !== false));
      } catch (err) {
        if (!cancel) setError(err.response?.data?.error || t('bookingsLoadFailed'));
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [t]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const bookingRows = await bookingService.list({ from: bounds.from, to: bounds.to });
      setBookings(bookingRows);
      setSelected((current) => {
        if (!current) return null;
        return bookingRows.find((booking) => String(booking.id) === String(current.id)) || null;
      });
    } catch (err) {
      setError(err.response?.data?.error || t('bookingsLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [bounds.from, bounds.to, t]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selected?.id) {
      setSelectedReceiptNumbers([]);
      return undefined;
    }
    let cancel = false;
    setSelectedReceiptNumbers([]);
    bookingService.get(selected.id)
      .then((booking) => {
        if (!cancel) setSelectedReceiptNumbers(booking.receipt_numbers || []);
      })
      .catch((err) => {
        if (!cancel) setError(err.response?.data?.error || t('bookingsLoadFailed'));
      });
    return () => {
      cancel = true;
    };
  }, [selected?.id, receiptRefresh, t]);

  useEffect(() => {
    if (!showModal || !form?.date) return undefined;
    let cancel = false;
    bookingService.list(form.date)
      .then((rows) => {
        if (!cancel) setDayBookings(rows);
      })
      .catch(() => {
        if (!cancel) setDayBookings(bookings);
      });
    return () => {
      cancel = true;
    };
  }, [showModal, form?.date, bookings]);

  const activeResources = resources.filter((resource) => resource.is_active !== false);
  const selectedPackage = packages.find((pkg) => String(pkg.id) === String(form?.package_id));
  const packageResources = resourcesForPackage(selectedPackage, activeResources);
  const selectedResource = packageResources.find((resource) => String(resource.id) === String(form?.resource_id))
    || packageResources[0];
  const advancePercent = collectAdvance && Number.isFinite(Number(selectedPackage?.advance_percent))
    ? Number(selectedPackage.advance_percent)
    : collectAdvance ? 25 : 0;
  const advanceDue = collectAdvance ? requiredAdvance(form?.agreed_price, advancePercent) : 0;
  const formAdvancePaid = editingBooking
    ? (Number(editingBooking.advance_paid) || 0) + (Number(form?.additional_advance) || 0)
    : Number(form?.advance_paid) || 0;
  const formBalance = bookingBalance(
    form?.agreed_price,
    editingBooking
      ? (Number(editingBooking.paid_amount ?? editingBooking.advance_paid) || 0) + (Number(form?.additional_advance) || 0)
      : form?.advance_paid ?? 0
  );
  const startTimes = startTimesFor(selectedResource, form?.date, selectedPackage?.base_minutes);
  const childLimit = Math.min(20, Number(selectedResource?.capacity) || 20);
  const playerLimit = Number(selectedResource?.capacity) || 1;
  const requestedPeople = eventVenue
    ? (Number(form?.child_count) || 0) + (Number(form?.adult_count) || 0)
    : Number(form?.players) || 1;
  const takesWhole = form?.exclusive === true || selectedPackage?.book_whole === true;
  const requestedPlaces = takesWhole
    ? (Number(selectedResource?.capacity) || requestedPeople)
    : requestedPeople;
  const peopleWord = term('people').toLowerCase();
  const timeOptions = startTimes;
  const pastBlocked = Boolean(form?.date) && (
    form.date < localDate() || (form.start_time && isPastBooking(form.date, form.start_time))
  );
  const dayBookingsForAvailability = dayBookings.filter(
    (booking) => !editingBooking || String(booking.id) !== String(editingBooking.id)
  );
  const selectedPlaces = form?.start_time && !pastBlocked
    ? placesAt(
      dayBookingsForAvailability,
      selectedResource,
      form.date,
      form.start_time,
      selectedPackage?.base_minutes,
      Date.now()
    )
    : null;
  const timeBlocked = Boolean(form?.start_time) && selectedPlaces && selectedPlaces.remaining < requestedPlaces;
  const checkinWarning = timeBlocked && (selectedPlaces.inside || 0) > 0;

  const applyPackage = (packageId, current) => {
    const pkg = packages.find((item) => String(item.id) === String(packageId));
    const linked = resourcesForPackage(pkg, activeResources);
    const resource = linked.find((item) => String(item.id) === String(current.resource_id)) || linked[0];
    const price = Number(pkg?.base_price) || 0;
    const percent = collectAdvance && Number.isFinite(Number(pkg?.advance_percent))
      ? Number(pkg.advance_percent)
      : collectAdvance ? 25 : 0;
    return {
      ...current,
      package_id: packageId,
      resource_id: resource ? String(resource.id) : '',
      agreed_price: moneyValue(price),
      advance_paid: editingBooking
        ? current.advance_paid
        : collectAdvance ? moneyValue(requiredAdvance(price, percent)) : '0.00',
      exclusive: pkg?.book_whole === true,
      players: String(pkg?.included_people || current.players || 1),
      answers: {},
    };
  };

  const openNew = (date, minutes) => {
    if (activeResources.length === 0) return;
    setEditingBooking(null);
    setForm(emptyForm(packages, activeResources, date, minutes, collectAdvance));
    setFormError('');
    setAddCustomer(false);
    setShowModal(true);
  };

  const openEdit = (booking) => {
    const start = wallParts(booking.starts_at);
    if (!start) {
      setError(t('bookingSaveFailed'));
      return;
    }
    setEditingBooking(booking);
    setForm({
      customer_name: booking.customer_name || '',
      customer_phone: booking.customer_phone || '',
      customer_id: booking.customer_id || '',
      child_name: booking.child_name || '',
      package_id: String(booking.package_id || ''),
      resource_id: String(booking.resource_id || ''),
      date: start.date,
      start_time: timeLabel(start.minutes),
      child_count: String(booking.child_count ?? 10),
      adult_count: String(booking.adult_count ?? 10),
      players: String(booking.people || 1),
      agreed_price: moneyValue(booking.agreed_price),
      additional_advance: '0.00',
      advance_payment_key: paymentRequestKey(),
      advance_method: 'cash',
      status: booking.status === 'reserved' ? 'confirmed' : 'pending',
      exclusive: booking.exclusive === true,
      notes: booking.notes || '',
      answers: Object.fromEntries((booking.answers || []).map((answer) => [answer.id, answer.value])),
    });
    setFormError('');
    setAddCustomer(false);
    setShowModal(true);
  };

  const lookup = async (phone) => {
    if (!phone.trim()) return;
    try {
      const customer = await customerService.lookupByPhone(phone.trim());
      setForm((prev) => ({
        ...prev,
        customer_id: customer?.id || '',
        customer_name: customer?.name || prev.customer_name,
      }));
    } catch {
      setForm((prev) => ({ ...prev, customer_id: '' }));
    }
  };

  useEffect(() => {
    if (!phoneMatch.customer) return;
    setForm((prev) => (prev ? {
      ...prev,
      customer_id: phoneMatch.customer.id || prev.customer_id,
      customer_name: phoneMatch.customer.name || prev.customer_name,
    } : prev));
  }, [phoneMatch.customer]);

  useEffect(() => {
    if (alreadyCustomer) setAddCustomer(false);
  }, [alreadyCustomer]);

  const save = async (event) => {
    event.preventDefault();
    setError('');
    setFormError('');
    setSaving(true);
    try {
      if (!form.start_time) throw new Error(t('chooseTime'));
      if (isPastBooking(form.date, form.start_time)) throw new Error(t('bookingPast'));
      if (timeBlocked) {
        throw new Error(checkinWarning
          ? t('bookingHeldCheckin', {
            inside: selectedPlaces.inside,
            count: selectedPlaces.remaining || 0,
            people: peopleWord,
          })
          : t('bookingHeld', { count: selectedPlaces?.remaining || 0, people: peopleWord }));
      }
      if (!form.resource_id) throw new Error(t('resource'));
      if (addCustomer) {
        if (!String(form.customer_name || '').trim()) {
          throw new Error(eventVenue ? t('parentCustomerRequired') : t('customerNameRequired'));
        }
        const phoneError = phoneValidationMessage(form.customer_phone, settings?.countryCode);
        if (phoneError) throw new Error(phoneError);
      }
      const payload = {
        event_booking: true,
        resource_id: form.resource_id,
        package_id: form.package_id,
        customer_id: form.customer_id || null,
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        add_customer: addCustomer,
        child_name: eventVenue ? form.child_name : '',
        child_count: eventVenue ? Number(form.child_count) : undefined,
        adult_count: eventVenue ? Number(form.adult_count) : undefined,
        people: eventVenue ? undefined : Number(form.players),
        starts_at: toOffsetIso(new Date(`${form.date}T${form.start_time}:00`)),
        agreed_price: Number(form.agreed_price),
        ...(editingBooking ? {} : {
          advance_paid: collectAdvance ? Number(form.advance_paid || 0) : 0,
          advance_method: collectAdvance ? form.advance_method : '',
        }),
        status: form.status,
        exclusive: form.exclusive,
        notes: form.notes,
        answers: form.answers,
      };
      let saved;
      if (editingBooking) {
        const additionalAdvance = Number(form.additional_advance) || 0;
        const currentAdvance = Number(editingBooking.advance_paid) || 0;
        const statusNeedsAdvance = form.status === 'confirmed' && currentAdvance < advanceDue;
        const updatePayload = {
          ...payload,
          status: additionalAdvance > 0 && statusNeedsAdvance ? 'pending' : form.status,
        };
        saved = await bookingService.update(editingBooking.id, updatePayload);
        setEditingBooking(saved);
        if (additionalAdvance > 0) {
          const payment = await bookingService.payAdvance(saved.id, {
            amount: additionalAdvance,
            payment_method: form.advance_method,
            expected_paid_amount: Number(saved.paid_amount ?? saved.advance_paid) || 0,
            idempotency_key: form.advance_payment_key,
          });
          saved = payment.booking;
          if (String(selected?.id) === String(saved.id)) {
            setReceiptRefresh((refresh) => refresh + 1);
          }
          setEditingBooking(saved);
          setForm((previous) => ({
            ...previous,
            additional_advance: '0.00',
            advance_payment_key: paymentRequestKey(),
          }));
          setReceiptJob(createBookingReceipt(saved, payment.payment_receipt));
          if (form.status === 'confirmed' && saved.status !== 'reserved') {
            saved = await bookingService.update(saved.id, { ...payload, status: 'confirmed' });
            setEditingBooking(saved);
          }
        }
      } else {
        saved = await bookingService.create(payload);
      }
      setSuccess(t(editingBooking ? 'bookingUpdated' : 'bookingCreated'));
      if (!editingBooking) setReceiptJob(createBookingReceipt(saved, saved.payment_receipt));
      else setSelected(saved);
      setShowModal(false);
      setEditingBooking(null);
      const starts = saved.service_date || form.date;
      if (starts < bounds.from || starts > bounds.to) setAnchor(starts);
      else await load();
    } catch (err) {
      const clash = err.response?.data?.booking;
      setFormError(clash ? t('slotTaken', { name: clash.customer_name || t('anotherBooking') }) : (err.response?.data?.error || err.message || t('bookingSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const createBookingReceipt = (booking, paymentReceipt) => {
    const total = Number(booking.agreed_price) || 0;
    const paid = Number(booking.paid_amount ?? booking.advance_paid) || 0;
    const balance = bookingBalance(total, paid);
    const sale = paymentReceipt?.sale || paymentReceipt?.sales?.[0];
    const receipt = mergeReceipt(settings?.receipt, settings?.receiptFooter);
    const paper = getReceiptPaperSize(receipt.paperSize);
    const saleNumber = String(paymentReceipt?.order_number || booking.id).replace(/^#/, '');
    const when = wallParts(booking.starts_at);
    const dateTime = when ? `${when.date} ${timeLabel(when.minutes)}` : '';
    const paymentAmount = Number(paymentReceipt?.total ?? paid) || 0;

    return {
      pageSize: receiptPrintPageSize(paper),
      preview: {
        businessName: storeName,
        currency,
        receipt,
        taxMode: paymentReceipt?.charges?.taxMode || sale?.tax_mode || 'none',
        taxRate: Number(paymentReceipt?.charges?.taxRate ?? sale?.tax_rate) || 0,
        taxIncluded: (paymentReceipt?.charges?.taxMode || sale?.tax_mode) === 'inclusive',
        items: [{
          name: sale?.item_name || t('bookingPayment'),
          note: [booking.package_name, booking.child_name || booking.customer_name, dateTime].filter(Boolean).join(' · '),
          price: paymentAmount,
        }],
        cashierName: user?.full_name || user?.fullName || user?.username || 'CASHIER',
        saleNumber,
        soldAt: sale?.sale_date || new Date().toISOString(),
        subtotal: paymentAmount,
        tax: Number(sale?.tax_amount) || 0,
        total: paymentAmount,
        tendered: paymentAmount,
        change: 0,
        totalLabel: t('paymentReceived'),
        tenderedLabel: t('paymentReceived'),
        extraTotalLines: [
          { label: t('bookingAgreedTotal'), value: total },
          { label: t('bookingBalance'), value: balance },
        ],
        showChange: false,
      },
    };
  };

  const run = async (action, booking) => {
    setError('');
    try {
      if (action === 'payBalance') {
        const balance = bookingBalance(
          booking.agreed_price,
          booking.paid_amount ?? booking.advance_paid ?? 0
        );
        const ok = await confirm({
          title: t('payBookingBalance'),
          message: t('payBookingBalanceConfirm', { amount: formatMoney(balance) }),
          confirmLabel: t('payBookingBalance'),
          cancelLabel: t('Cancel'),
          variant: 'primary',
        });
        if (!ok) return;
        const result = await bookingService.payBalance(booking.id, { payment_method: 'cash' });
        setSelected(result.booking);
        setReceiptRefresh((refresh) => refresh + 1);
        setSuccess(t('bookingBalancePaid'));
        setReceiptJob(createBookingReceipt(result.booking, result.payment_receipt));
        await load();
        return;
      }
      if (action === 'cancel') {
        const start = wallParts(booking.starts_at);
        const ok = await confirm({
          title: t('cancelBookingTitle'),
          message: t('cancelBookingConfirm', {
            name: booking.child_name || booking.customer_name || t('walkIn'),
            time: start ? timeLabel(start.minutes) : '',
          }),
          confirmLabel: t('cancelBooking'),
          cancelLabel: t('Cancel'),
          variant: 'danger',
        });
        if (!ok) return;
        await bookingService.cancel(booking.id);
      }
      setSelected(null);
      setSuccess(t('bookingUpdated'));
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('bookingSaveFailed'));
    }
  };

  if (!ready) return <AdminLoading />;

  const startClock = selected ? wallParts(selected.starts_at) : null;
  const endClock = selected ? wallParts(selected.planned_ends_at) : null;
  const selectedStatus = selected?.status === 'reserved'
    ? t('confirmed')
    : selected?.status === 'pending' ? t('pendingStatus') : t(selected?.status);
  const selectedStatusClass = selected?.status === 'pending'
    ? 'text-bg-warning'
    : selected?.status === 'reserved' ? 'text-bg-success' : 'text-bg-secondary';
  const selectedPaid = Number(selected?.paid_amount ?? selected?.advance_paid ?? 0) || 0;
  const selectedBalance = bookingBalance(selected?.agreed_price, selectedPaid);

  return (
    <div className="page-content bookings-page">
      <PageHeader title={t('bookings')} subtitle={t('bookingsSubtitle')} />
      <AdminAlerts success={success} error={error} onClearSuccess={() => setSuccess('')} onClearError={() => setError('')} />

      <BookingCalendar
        view={view}
        anchor={anchor}
        bookings={bookings}
        resources={resources}
        selectedId={selected?.id}
        loading={loading}
        onViewChange={setView}
        onAnchorChange={setAnchor}
        onSelect={(booking) => setSelected((current) => (
          current && String(current.id) === String(booking.id) ? null : booking
        ))}
        onCreate={openNew}
      >
        {selected && (
          <div className="bkcal-detail is-selected">
            <div className="bkcal-detail-content">
              <div className="bkcal-detail-heading">
                <strong>{selected.child_name || selected.customer_name || t('walkIn')}</strong>
                <span className={`badge rounded-pill ${selectedStatusClass}`}>{selectedStatus}</span>
              </div>
              <div className="bkcal-detail-meta">
                {(startClock || endClock) && (
                  <span className="bkcal-detail-time">
                    <i className="bi bi-clock me-1" />
                    {startClock ? timeLabel(startClock.minutes) : ''}
                    {endClock ? `–${timeLabel(endClock.minutes)}` : ''}
                  </span>
                )}
                {selected.resource_name && <span className="badge bg-light text-dark border">{selected.resource_name}</span>}
                {selected.package_name && <span className="badge bg-light text-dark border">{selected.package_name}</span>}
                {selected.checkin_code && (
                  <span className="badge bg-light text-dark border">
                    {t('checkinCode', { code: selected.checkin_code })}
                  </span>
                )}
                {selected.agreed_price != null && (
                  <span className="badge bg-light text-dark border">
                    {t('bookingAgreedTotal')}: {formatMoney(selected.agreed_price)}
                  </span>
                )}
              </div>
              {(selected.customer_phone || (selected.child_name && selected.customer_name)) && (
                <div className="bkcal-detail-contact small text-muted">
                  {selected.child_name && selected.customer_name && (
                    <span>{t('parentCustomer')}: {selected.customer_name}</span>
                  )}
                  {selected.customer_phone && <span>{selected.customer_phone}</span>}
                </div>
              )}
              {selected.agreed_price != null && (
                <div className="bkcal-detail-payments">
                  <span className="badge rounded-pill text-bg-success">
                    {t('amountPaid')}: {formatMoney(selectedPaid)}
                  </span>
                  <span className={`badge rounded-pill ${selectedBalance > 0 ? 'text-bg-warning' : 'text-bg-success'}`}>
                    {t('bookingBalance')}: {formatMoney(selectedBalance)}
                  </span>
                </div>
              )}
              {selectedReceiptNumbers.length > 0 && (
                <div className="bkcal-detail-payments">
                  <span className="small text-muted">{t('bookingReceiptNumbers')}:</span>
                  {selectedReceiptNumbers.map((receiptNumber) => (
                    <span key={receiptNumber} className="badge bg-light text-dark border">
                      {receiptNumber}
                    </span>
                  ))}
                </div>
              )}
              {(selected.answers || []).length > 0 && (
                <div className="bkcal-detail-answers">
                  {selected.answers.map((answer) => (
                    <div key={answer.id} className="bkcal-detail-answer">
                      <span>{answer.label}</span>
                      <strong>{answer.value}</strong>
                    </div>
                  ))}
                </div>
              )}
              {selected.notes && (
                <div className="bkcal-detail-notes">
                  <span>{t('bookingNotes')}:</span> {selected.notes}
                </div>
              )}
            </div>
            {(WAITING.has(selected.status) || selected.status === 'checked_in') && (
              <div className="bkcal-detail-actions">
                {WAITING.has(selected.status) && (
                  <button type="button" className="btn btn-outline-primary" onClick={() => openEdit(selected)}>
                    <i className="bi bi-pencil me-1" />{t('editBooking')}
                  </button>
                )}
                {WAITING.has(selected.status) && selectedBalance > 0 && (
                  <button type="button" className="btn btn-primary" onClick={() => run('payBalance', selected)}>
                    <i className="bi bi-cash-coin me-1" />{t('payBookingBalance')}
                  </button>
                )}
                <button type="button" className="btn btn-outline-danger" onClick={() => run('cancel', selected)}>{t('cancelBooking')}</button>
              </div>
            )}
          </div>
        )}
      </BookingCalendar>

      {showModal && form && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <form onSubmit={save}>
                <div className="modal-header">
                  <h5 className="modal-title">
                    {editingBooking ? t('editBooking') : eventVenue ? t('newEventBooking') : t('newBooking')}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => {
                      setShowModal(false);
                      setEditingBooking(null);
                    }}
                    aria-label="Close"
                  />
                </div>
                <div className="modal-body">
                  <p className="text-muted small">
                    {eventVenue
                      ? t(collectAdvance ? 'eventBookingHelp' : 'eventBookingHelpPlain')
                      : t(collectAdvance ? 'bookingHelp' : 'bookingHelpPlain', { resource: term('resource').toLowerCase() })}
                  </p>
                  {formError && <div className="alert alert-danger py-2">{formError}</div>}
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-parent">{eventVenue ? t('parentCustomer') : t('customer')}{addCustomer ? ' *' : ''}</label>
                      <input
                        id="booking-parent"
                        className={`form-control${nameLocked ? ' bg-light' : ''}`}
                        value={nameLocked ? matchedName : form.customer_name}
                        onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                        required
                        readOnly={nameLocked}
                        autoFocus
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-phone">{t('phone')}{addCustomer ? ' *' : ''}</label>
                      <input
                        id="booking-phone"
                        className="form-control"
                        inputMode="tel"
                        placeholder="0771234567"
                        value={form.customer_phone}
                        onChange={(e) => setForm({ ...form, customer_phone: e.target.value, customer_id: '' })}
                        onBlur={(e) => lookup(e.target.value)}
                        required
                      />
                      <CustomerPhoneMatch status={phoneMatch.status} customer={phoneMatch.customer} showNew={addCustomer} />
                    </div>
                    {eventVenue && (
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="booking-child">{t('birthdayChild')}</label>
                        <input
                          id="booking-child"
                          className="form-control"
                          value={form.child_name}
                          onChange={(e) => setForm({ ...form, child_name: e.target.value })}
                          required
                        />
                      </div>
                    )}
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-package">{t('package')}</label>
                      <select
                        id="booking-package"
                        className="form-select"
                        value={form.package_id}
                        onChange={(e) => setForm((prev) => applyPackage(e.target.value, prev))}
                        required
                      >
                        {packages.map((pkg) => (
                          <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
                        ))}
                      </select>
                      <div className="form-text">{t('packageSetUnder')}</div>
                    </div>
                    {(packageResources.length > 1 || resources.length > 1) && (
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="booking-resource">{term('resource')}</label>
                        <select
                          id="booking-resource"
                          className="form-select"
                          value={form.resource_id}
                          onChange={(e) => setForm({ ...form, resource_id: e.target.value, start_time: '' })}
                          required
                        >
                          {packageResources.map((resource) => (
                            <option key={resource.id} value={resource.id}>{resource.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-date">{t('date')}</label>
                      <input
                        id="booking-date"
                        type="date"
                        className="form-control"
                        min={localDate()}
                        value={form.date}
                        onChange={(e) => setForm({ ...form, date: e.target.value, start_time: '' })}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-time">{t('startTime')}</label>
                      <select
                        id="booking-time"
                        className="form-select"
                        value={form.start_time}
                        onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                        required
                      >
                        <option value="">{t('chooseTime')}</option>
                        {timeOptions.map((slot) => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                      {pastBlocked && (
                        <div className="alert alert-danger py-2 mt-2 mb-0">{t('bookingPast')}</div>
                      )}
                      {!pastBlocked && !startTimes.length && (
                        <div className="alert alert-warning py-2 mt-2 mb-0">
                          {form.date === localDate() ? t('noTimesLeftToday') : t('noTimesLeft')}
                        </div>
                      )}
                      {timeBlocked && (
                        <div className="alert alert-danger py-2 mt-2 mb-0">
                          {checkinWarning
                            ? t('bookingHeldCheckin', {
                              inside: selectedPlaces.inside,
                              count: selectedPlaces.remaining,
                              people: peopleWord,
                            })
                            : t('bookingHeld', { count: selectedPlaces.remaining, people: peopleWord })}
                        </div>
                      )}
                      {selectedPlaces && form.start_time && !timeBlocked && (
                        <div className="form-text">
                          {t('bookingPlacesLeft', {
                            count: selectedPlaces.remaining,
                            capacity: selectedPlaces.capacity || selectedResource?.capacity,
                            people: peopleWord,
                          })}
                          {selectedPlaces.inside > 0
                            ? ` · ${t('childrenInside', {
                              count: selectedPlaces.inside,
                              capacity: selectedPlaces.capacity || selectedResource?.capacity,
                              people: peopleWord,
                            })}`
                            : ''}
                        </div>
                      )}
                      {eventVenue && <div className="form-text">{t('leaveHourBetween')}</div>}
                    </div>
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-duration">{t('durationHours')}</label>
                      <input
                        id="booking-duration"
                        className="form-control bg-light"
                        value={durationHours(selectedPackage)}
                        readOnly
                      />
                    </div>
                    {eventVenue ? (
                      <>
                        <div className="col-md-6">
                          <label className="form-label" htmlFor="booking-children">{t('childrenCount')}</label>
                          <input
                            id="booking-children"
                            type="number"
                            min="0"
                            max={childLimit}
                            className="form-control"
                            value={form.child_count}
                            onChange={(e) => setForm({ ...form, child_count: e.target.value })}
                          />
                          <div className="form-text">{t('upToChildren', { count: childLimit })}</div>
                        </div>
                        <div className="col-md-6">
                          <label className="form-label" htmlFor="booking-adults">{t('adultsCount')}</label>
                          <input
                            id="booking-adults"
                            type="number"
                            min="0"
                            className="form-control"
                            value={form.adult_count}
                            onChange={(e) => setForm({ ...form, adult_count: e.target.value })}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="booking-players">{term('people')}</label>
                        <input
                          id="booking-players"
                          type="number"
                          min="1"
                          max={playerLimit}
                          className="form-control"
                          value={form.players}
                          onChange={(e) => setForm({ ...form, players: e.target.value })}
                        />
                      </div>
                    )}
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-price">{t('agreedPrice', { symbol: symbol || '' })}</label>
                      <input
                        id="booking-price"
                        className="form-control bg-light"
                        value={form.agreed_price}
                        readOnly
                      />
                    </div>
                    {collectAdvance && (
                      <>
                        <div className="col-md-6">
                          <label className="form-label" htmlFor="booking-advance">
                            {t('addAdvancePayment', { symbol: symbol || '' })}
                          </label>
                          <input
                            id="booking-advance"
                            type="number"
                            min="0"
                            max={editingBooking
                              ? Math.max(0, Number(form.agreed_price) - Number(editingBooking.paid_amount ?? editingBooking.advance_paid ?? 0))
                              : form.agreed_price}
                            step="0.01"
                            className="form-control"
                            value={editingBooking ? form.additional_advance : form.advance_paid}
                            onChange={(e) => {
                              const next = e.target.value;
                              if (editingBooking) {
                                const totalAdvance = (Number(editingBooking.advance_paid) || 0) + (Number(next) || 0);
                                setForm({
                                  ...form,
                                  additional_advance: next,
                                  advance_payment_key: paymentRequestKey(),
                                  status: form.status === 'confirmed' && totalAdvance < advanceDue ? 'pending' : form.status,
                                });
                              } else {
                                const paid = Number(next);
                                setForm({
                                  ...form,
                                  advance_paid: next,
                                  status: form.status === 'confirmed' && !(paid >= advanceDue) ? 'pending' : form.status,
                                });
                              }
                            }}
                            required
                          />
                          {editingBooking && (
                            <div className="form-text">
                              {t('amountPaid')}: {formatMoney(editingBooking.paid_amount ?? editingBooking.advance_paid ?? 0)}
                            </div>
                          )}
                          {!editingBooking && (
                            <div className="form-text">
                              {t('advanceShareHelp', { percent: advancePercent, amount: formatMoney(advanceDue) })}
                            </div>
                          )}
                        </div>
                        <div className="col-md-6">
                          <label className="form-label" htmlFor="booking-method">{t('advanceMethod')}</label>
                          <select
                            id="booking-method"
                            className="form-select"
                            value={form.advance_method}
                            onChange={(e) => setForm({ ...form, advance_method: e.target.value })}
                            required
                          >
                            <option value="cash">{t('cash')}</option>
                            <option value="card">{t('card')}</option>
                          </select>
                        </div>
                        <div className="col-md-6">
                          <label className="form-label d-block">{t('bookingBalance')}</label>
                          <span className={`badge fs-6 ${formBalance > 0 ? 'bg-warning text-dark' : 'bg-success'}`}>
                            {formatMoney(formBalance)}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="booking-status">{t('status')}</label>
                      <select
                        id="booking-status"
                        className="form-select"
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        required
                      >
                        <option value="pending">{t('pendingStatus')}</option>
                        <option value="confirmed" disabled={collectAdvance && formAdvancePaid < advanceDue}>{t('confirmed')}</option>
                      </select>
                      {collectAdvance && <div className="form-text">{t('confirmNeedsAdvance')}</div>}
                    </div>
                    {selectedResource?.booking_mode === 'shared' && (
                      <div className="col-md-6 d-flex align-items-end">
                        <label className="form-check mb-2">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={form.exclusive}
                            onChange={(e) => setForm({ ...form, exclusive: e.target.checked })}
                          />
                          <span className="form-check-label">
                            {eventVenue ? t('exclusivePlay') : t('exclusiveResource', { resource: term('resource').toLowerCase() })}
                          </span>
                        </label>
                      </div>
                    )}
                    {(selectedPackage?.questions || []).map((question) => (
                      <div className="col-md-6" key={question.id}>
                        <label className="form-label" htmlFor={`booking-answer-${question.id}`}>
                          {question.label}{question.required ? ' *' : ''}
                        </label>
                        <input
                          id={`booking-answer-${question.id}`}
                          type={question.type === 'number' ? 'number' : question.type === 'date' ? 'date' : 'text'}
                          min={question.type === 'number' ? '0' : undefined}
                          className="form-control"
                          value={form.answers[question.id] || ''}
                          required={question.required}
                          onChange={(e) => setForm({
                            ...form,
                            answers: { ...form.answers, [question.id]: e.target.value },
                          })}
                        />
                      </div>
                    ))}
                    <div className="col-12">
                      <label className="form-label" htmlFor="booking-notes">{eventVenue ? t('inclusionsNotes') : t('bookingNotes')}</label>
                      <textarea
                        id="booking-notes"
                        className="form-control"
                        rows={3}
                        placeholder={eventVenue ? t('inclusionsPlaceholder') : t('bookingNotesPlaceholder')}
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      />
                    </div>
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
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => {
                      setShowModal(false);
                      setEditingBooking(null);
                    }}
                  >
                    {t('Cancel')}
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving || timeBlocked || pastBlocked}>
                    {t('saveBooking')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      <ReceiptPrintLayer job={receiptJob} onDone={() => setReceiptJob(null)} />
    </div>
  );
}

export default Bookings;
