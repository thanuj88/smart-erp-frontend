import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import PaginationBar from '../components/PaginationBar';
import { usePagination } from '../hooks/usePagination';
import { useConfirm } from '../contexts/ConfirmContext';
import { resourceService } from '../services';
import { useAuth } from '../contexts/AuthContext';

const DAYS = [
  ['mon', 'Mon'],
  ['tue', 'Tue'],
  ['wed', 'Wed'],
  ['thu', 'Thu'],
  ['fri', 'Fri'],
  ['sat', 'Sat'],
  ['sun', 'Sun'],
];

const emptyForm = () => ({
  name: '',
  capacity: '8',
  open: '09:00',
  close: '21:00',
  closed: [],
  is_active: true,
});

function hoursPayload(form) {
  return Object.fromEntries(
    DAYS.map(([day]) => [day, form.closed.includes(day) ? null : { open: form.open, close: form.close }])
  );
}

function formFromResource(resource) {
  const hours = resource.opening_hours || {};
  const openDay = DAYS.map(([day]) => hours[day]).find(Boolean);
  return {
    name: resource.name || '',
    capacity: String(resource.capacity || 1),
    open: openDay?.open || '09:00',
    close: openDay?.close || '21:00',
    closed: DAYS.map(([day]) => day).filter((day) => !hours[day]),
    is_active: resource.is_active !== false,
    booking_mode: resource.booking_mode || 'exclusive',
  };
}

function Resources() {
  const { t } = useTranslation();
  const { term, user } = useAuth();
  const defaultMode = user?.venueProfile?.resourceMode || 'exclusive';
  const { confirm } = useConfirm();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setRows(await resourceService.list());
    } catch (err) {
      setError(err.response?.data?.error || t('resourcesLoadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const { page, setPage, pageItems, total, totalPages, pageSize } = usePagination(rows);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm(), booking_mode: defaultMode });
    setShowModal(true);
  };

  const openEdit = (resource) => {
    setEditing(resource);
    setForm(formFromResource(resource));
    setShowModal(true);
  };

  const save = async (event) => {
    event.preventDefault();
    setError('');
    const payload = {
      name: form.name,
      capacity: Number(form.capacity),
      opening_hours: hoursPayload(form),
      is_active: form.is_active,
      booking_mode: form.booking_mode,
    };
    try {
      if (editing) await resourceService.update(editing.id, payload);
      else await resourceService.create(payload);
      setSuccess(editing ? t('resourceUpdated') : t('resourceCreated'));
      setShowModal(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('resourceSaveFailed'));
    }
  };

  const remove = async (resource) => {
    const ok = await confirm({
      title: t('deleteResource'),
      message: t('deleteResourceConfirm'),
      confirmLabel: t('Delete'),
      cancelLabel: t('Cancel'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await resourceService.delete(resource.id);
      setSuccess(t('resourceDeleted'));
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('resourceSaveFailed'));
    }
  };

  if (loading) return <AdminLoading />;

  return (
    <div className="page-content table-page">
      <PageHeader
        title={term('resources')}
        subtitle={t('resourcesSubtitle')}
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <i className="bi bi-plus-circle me-2"></i>
            {t('addResource')}
          </button>
        }
      />
      <AdminAlerts success={success} error={error} onClearSuccess={() => setSuccess('')} onClearError={() => setError('')} />
      <div className="card table-panel">
        <div className="table-responsive">
          <table className="table table-hover admin-table mb-0">
            <thead className="table-light">
              <tr>
                <th>{t('name')}</th>
                <th>{t('capacity')}</th>
                <th>{t('bookingMode')}</th>
                <th>{t('hours')}</th>
                <th>{t('status')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((resource) => (
                <tr key={resource.id}>
                  <td className="fw-semibold">
                    {resource.name}
                    {resource.starter && <span className="badge bg-light text-dark border ms-2">{t('sample')}</span>}
                  </td>
                  <td>{resource.capacity}</td>
                  <td>{resource.booking_mode === 'shared' ? t('bookingModeShared') : t('bookingModeExclusive')}</td>
                  <td>{formFromResource(resource).open}–{formFromResource(resource).close}</td>
                  <td>{resource.is_active === false ? t('inactive') : t('active')}</td>
                  <td className="text-end">
                    <button type="button" className="btn btn-sm btn-outline-secondary me-2" onClick={() => openEdit(resource)}>
                      {t('edit')}
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => remove(resource)}>
                      {t('Delete')}
                    </button>
                  </td>
                </tr>
              ))}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-muted">{t('noResources')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} label={term('resources')} />
      </div>

      {showModal && (
        <div className="modal show d-block zone-modal-backdrop" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog zone-modal-dialog">
            <div className="modal-content">
              <form onSubmit={save}>
                <div className="modal-header">
                  <h5 className="modal-title">{editing ? t('editResource') : t('addResource')}</h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)} aria-label="Close"></button>
                </div>
                <div className="modal-body">
                  <div className="row g-2 mb-2">
                    <div className="col-8">
                      <label className="form-label" htmlFor="resource-name">{t('name')}</label>
                      <input id="resource-name" className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                    </div>
                    <div className="col-4">
                      <label className="form-label" htmlFor="resource-capacity">{t('capacity')}</label>
                      <input id="resource-capacity" type="number" min="1" className="form-control" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} required />
                    </div>
                  </div>
                  <label className="form-label" htmlFor="resource-mode">{t('bookingMode')}</label>
                  <select id="resource-mode" className="form-select mb-1" value={form.booking_mode} onChange={(e) => setForm({ ...form, booking_mode: e.target.value })}>
                    <option value="exclusive">{t('bookingModeExclusive')}</option>
                    <option value="shared">{t('bookingModeShared')}</option>
                  </select>
                  <div className="form-text mb-2">
                    {form.booking_mode === 'shared' ? t('bookingModeSharedHelp') : t('bookingModeExclusiveHelp')}
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col">
                      <label className="form-label" htmlFor="resource-open">{t('opens')}</label>
                      <input id="resource-open" type="time" className="form-control" value={form.open} onChange={(e) => setForm({ ...form, open: e.target.value })} required />
                    </div>
                    <div className="col">
                      <label className="form-label" htmlFor="resource-close">{t('closes')}</label>
                      <input id="resource-close" type="time" className="form-control" value={form.close} onChange={(e) => setForm({ ...form, close: e.target.value })} required />
                    </div>
                  </div>
                  <div className="mb-2">
                    <div className="form-label">{t('closedDays')}</div>
                    <div className="d-flex flex-wrap gap-2">
                      {DAYS.map(([day, label]) => (
                        <label key={day} className="form-check-label border rounded px-2 py-1">
                          <input
                            type="checkbox"
                            className="form-check-input me-1"
                            checked={form.closed.includes(day)}
                            onChange={(e) => setForm({
                              ...form,
                              closed: e.target.checked ? [...form.closed, day] : form.closed.filter((item) => item !== day),
                            })}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="form-check">
                    <input type="checkbox" className="form-check-input" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                    <span className="form-check-label">{t('active')}</span>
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
    </div>
  );
}

export default Resources;
