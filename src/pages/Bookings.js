import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import BookingCalendar from '../components/BookingCalendar';
import CheckinPrintLayer from '../components/CheckinPrintLayer';
import { useAuth } from '../contexts/AuthContext';
import { useBusinessName } from '../contexts/TenantSettingsContext';
import { bookingService, customerService, packageService, resourceService } from '../services';
import { fromLocalInput, localDate, timeLabel, toOffsetIso } from '../utils/bookingTime';
import { visibleBounds, wallParts } from '../utils/bookingCalendar';
import { checkinPrintJob } from '../utils/checkinTicket';

function Bookings() {
  const { t } = useTranslation();
  const { term } = useAuth();
  const storeName = useBusinessName();
  const [printJob, setPrintJob] = useState(null);

  const printCheckin = (booking) => {
    const job = checkinPrintJob(booking, {
      store: storeName,
      label: t('checkinTicket'),
      guestFallback: t('walkIn'),
    });
    if (job) setPrintJob(job);
  };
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
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(null);
  const [phone, setPhone] = useState('');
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

  const openNew = (date, minutes) => {
    if (resources.length === 0) return;
    const [year, month, day] = date.split('-').map(Number);
    const when = new Date(year, month - 1, day, Math.floor(minutes / 60), minutes % 60, 0, 0);
    const local = new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setForm({
      resource_id: String(resources[0].id),
      package_id: packages[0] ? String(packages[0].id) : '',
      people: '1',
      starts_local: local,
      walk_in: false,
      customer_id: '',
      customer_name: '',
      answers: {},
    });
    setPhone('');
    setShowModal(true);
  };

  const lookup = async () => {
    if (!phone.trim()) return;
    try {
      const customer = await customerService.lookupByPhone(phone.trim());
      setForm((prev) => ({ ...prev, customer_id: customer?.id || '', customer_name: customer?.name || '' }));
      if (!customer) setError(t('customerNotFound'));
    } catch {
      setForm((prev) => ({ ...prev, customer_id: '', customer_name: '' }));
      setError(t('customerNotFound'));
    }
  };

  const create = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const created = await bookingService.create({
        resource_id: form.resource_id,
        package_id: form.package_id,
        people: Number(form.people),
        customer_id: form.customer_id || null,
        starts_at: form.walk_in ? toOffsetIso(new Date()) : fromLocalInput(form.starts_local),
        walk_in: form.walk_in,
        answers: form.answers,
      });
      setSuccess(form.walk_in ? t('walkInStarted', { code: created.checkin_code || '' }) : t('bookingCreated'));
      if (form.walk_in) printCheckin(created);
      setShowModal(false);
      const starts = form.walk_in ? localDate() : form.starts_local.slice(0, 10);
      if (starts < bounds.from || starts > bounds.to) setAnchor(starts);
      else await load();
    } catch (err) {
      const clash = err.response?.data?.booking;
      setError(clash ? t('slotTaken', { name: clash.customer_name || t('anotherBooking') }) : (err.response?.data?.error || t('bookingSaveFailed')));
    }
  };

  const run = async (action, booking) => {
    setError('');
    try {
      if (action === 'check-in') {
        const checked = await bookingService.checkIn(booking.id, toOffsetIso(new Date()));
        printCheckin(checked);
        setSuccess(t('walkInStarted', { code: checked.checkin_code || '' }));
      }
      if (action === 'cancel') await bookingService.cancel(booking.id);
      if (action === 'no-show') await bookingService.noShow(booking.id);
      setSelected(null);
      if (action !== 'check-in') setSuccess(t('bookingUpdated'));
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('bookingSaveFailed'));
    }
  };

  if (!ready) return <AdminLoading />;

  const startClock = selected ? wallParts(selected.starts_at) : null;
  const endClock = selected ? wallParts(selected.planned_ends_at) : null;

  return (
    <div className="page-content">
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
        onSelect={setSelected}
        onCreate={openNew}
      >
        {selected && (
          <div className="bkcal-detail">
            <div>
              <strong>{selected.customer_name || t('walkIn')}</strong>
              <div className="text-muted">
                {startClock ? timeLabel(startClock.minutes) : ''}
                {endClock ? `–${timeLabel(endClock.minutes)}` : ''}
                {' · '}
                {selected.resource_name} · {selected.package_name} · {t(selected.status)}
                {selected.checkin_code ? ` · ${t('checkinCode', { code: selected.checkin_code })}` : ''}
              </div>
              {(selected.answers || []).length > 0 && (
                <ul className="list-unstyled small mb-0 mt-1">
                  {selected.answers.map((answer) => (
                    <li key={answer.id}><span className="text-muted">{answer.label}:</span> {answer.value}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="d-flex flex-wrap gap-2">
              {selected.status === 'reserved' && (
                <button type="button" className="btn btn-primary" onClick={() => run('check-in', selected)}>{t('checkIn')}</button>
              )}
              {selected.status === 'reserved' && (
                <button type="button" className="btn btn-outline-secondary" onClick={() => run('no-show', selected)}>{t('noShow')}</button>
              )}
              {(selected.status === 'reserved' || selected.status === 'checked_in') && (
                <button type="button" className="btn btn-outline-danger" onClick={() => run('cancel', selected)}>{t('cancelBooking')}</button>
              )}
              <button type="button" className="btn btn-outline-secondary" onClick={() => setSelected(null)}>{t('close')}</button>
            </div>
          </div>
        )}
      </BookingCalendar>

      {showModal && form && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <form onSubmit={create}>
                <div className="modal-header">
                  <h5 className="modal-title">{t('newBooking')}</h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)} aria-label="Close"></button>
                </div>
                <div className="modal-body">
                  <label className="form-label" htmlFor="booking-resource">{term('resource')}</label>
                  <select id="booking-resource" className="form-select mb-3" value={form.resource_id} onChange={(e) => setForm({ ...form, resource_id: e.target.value })}>
                    {resources.map((resource) => (
                      <option key={resource.id} value={resource.id}>{resource.name}</option>
                    ))}
                  </select>
                  <label className="form-label" htmlFor="booking-package">{t('package')}</label>
                  <select id="booking-package" className="form-select mb-3" value={form.package_id} onChange={(e) => setForm({ ...form, package_id: e.target.value, answers: {} })} required>
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
                    ))}
                  </select>
                  {packages.find((pkg) => String(pkg.id) === String(form.package_id))?.book_whole && (
                    <p className="small text-muted">{t('bookWholeHelp')}</p>
                  )}
                  <label className="form-label" htmlFor="booking-start">{t('starts')}</label>
                  <input id="booking-start" type="datetime-local" className="form-control mb-3" value={form.starts_local} onChange={(e) => setForm({ ...form, starts_local: e.target.value })} disabled={form.walk_in} required={!form.walk_in} />
                  <label className="form-label" htmlFor="booking-people">{term('people')}</label>
                  <input id="booking-people" type="number" min="1" className="form-control mb-3" value={form.people} onChange={(e) => setForm({ ...form, people: e.target.value })} required />
                  {(packages.find((pkg) => String(pkg.id) === String(form.package_id))?.questions || []).map((question) => (
                    <div key={question.id}>
                      <label className="form-label" htmlFor={`booking-answer-${question.id}`}>
                        {question.label}{question.required ? ' *' : ''}
                      </label>
                      <input
                        id={`booking-answer-${question.id}`}
                        type={question.type === 'number' ? 'number' : 'text'}
                        min={question.type === 'number' ? '0' : undefined}
                        className="form-control mb-3"
                        value={form.answers[question.id] || ''}
                        required={question.required}
                        onChange={(e) => setForm({
                          ...form,
                          answers: { ...form.answers, [question.id]: e.target.value },
                        })}
                      />
                    </div>
                  ))}
                  <label className="form-label" htmlFor="booking-phone">{t('customerPhone')}</label>
                  <div className="input-group mb-2">
                    <input id="booking-phone" className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    <button type="button" className="btn btn-outline-secondary" onClick={lookup}>{t('find')}</button>
                  </div>
                  {form.customer_name && <p className="small text-success">{form.customer_name}</p>}
                  <label className="form-check">
                    <input type="checkbox" className="form-check-input" checked={form.walk_in} onChange={(e) => setForm({ ...form, walk_in: e.target.checked })} />
                    <span className="form-check-label">{t('walkInNow')}</span>
                  </label>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowModal(false)}>{t('Cancel')}</button>
                  <button type="submit" className="btn btn-primary">{t('save')}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      <CheckinPrintLayer job={printJob} onDone={() => setPrintJob(null)} />
    </div>
  );
}

export default Bookings;
