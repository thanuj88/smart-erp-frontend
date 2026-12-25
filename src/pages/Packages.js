import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import PaginationBar from '../components/PaginationBar';
import { usePagination } from '../hooks/usePagination';
import { useConfirm } from '../contexts/ConfirmContext';
import { packageService, resourceService } from '../services';
import { useTenantSettings } from '../contexts/TenantSettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { usesBookingAdvance } from '../config/venueTypes';

const MAX_QUESTIONS = 4;

const emptyForm = () => ({
  name: '',
  base_minutes: '60',
  base_price: '10',
  extension_minutes: '30',
  extension_price: '4',
  grace_minutes: '5',
  included_people: '1',
  price_per_extra_person: '0',
  resource_ids: [],
  questions: [],
  book_whole: false,
  advance_percent: '25',
  is_active: true,
});

function newQuestion() {
  const suffix = Math.random().toString(36).slice(2, 8);
  return { id: `q${suffix}`, label: '', type: 'text', required: true };
}

function Packages() {
  const { t } = useTranslation();
  const { term, user } = useAuth();
  const collectAdvance = usesBookingAdvance(user?.venueProfile?.type);
  const { confirm } = useConfirm();
  const { formatMoney } = useTenantSettings();
  const [rows, setRows] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [zoneError, setZoneError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [packages, resourceRows] = await Promise.all([packageService.list(), resourceService.list()]);
      setRows(packages);
      setResources(resourceRows);
    } catch (err) {
      setError(err.response?.data?.error || t('packagesLoadFailed'));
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
    setForm({ ...emptyForm(), resource_ids: resources.map((resource) => String(resource.id)) });
    setZoneError('');
    setShowModal(true);
  };

  const openEdit = (pkg) => {
    setEditing(pkg);
    setForm({
      name: pkg.name || '',
      base_minutes: String(pkg.base_minutes ?? 60),
      base_price: String(pkg.base_price ?? 0),
      extension_minutes: String(pkg.extension_minutes ?? 30),
      extension_price: String(pkg.extension_price ?? 0),
      grace_minutes: String(pkg.grace_minutes ?? 5),
      included_people: String(pkg.included_people ?? 1),
      price_per_extra_person: String(pkg.price_per_extra_person ?? 0),
      resource_ids: (pkg.resource_ids || []).map(String),
      questions: (pkg.questions || []).map((question) => ({ ...question })),
      book_whole: pkg.book_whole === true,
      advance_percent: String(pkg.advance_percent ?? 25),
      is_active: pkg.is_active !== false,
    });
    setZoneError('');
    setShowModal(true);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      const nameInput = event.target.querySelector('#package-name');
      if (nameInput) {
        nameInput.setCustomValidity(t('packageNameRequired'));
        nameInput.reportValidity();
        nameInput.setCustomValidity('');
      }
      return;
    }
    if (!form.resource_ids.length) {
      setZoneError(t('chooseAtLeastOneZone', { resource: term('resource').toLowerCase() }));
      return;
    }
    setZoneError('');
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        base_minutes: Number(form.base_minutes),
        base_price: Number(form.base_price),
        extension_minutes: Number(form.extension_minutes),
        extension_price: Number(form.extension_price),
        grace_minutes: Number(form.grace_minutes),
        included_people: Number(form.included_people),
        price_per_extra_person: Number(form.price_per_extra_person),
        advance_percent: collectAdvance ? Number(form.advance_percent) : 0,
      };
      if (editing) await packageService.update(editing.id, payload);
      else await packageService.create(payload);
      setSuccess(editing ? t('packageUpdated') : t('packageCreated'));
      setShowModal(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('packageSaveFailed'));
    }
  };

  const remove = async (pkg) => {
    const ok = await confirm({
      title: t('deletePackage'),
      message: t('deletePackageConfirm'),
      confirmLabel: t('Delete'),
      cancelLabel: t('Cancel'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await packageService.delete(pkg.id);
      setSuccess(t('packageDeleted'));
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('packageSaveFailed'));
    }
  };

  const updateQuestion = (id, patch) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((question) => (question.id === id ? { ...question, ...patch } : question)),
    }));
  };

  const toggleResource = (id) => {
    const key = String(id);
    setForm((prev) => ({
      ...prev,
      resource_ids: prev.resource_ids.includes(key)
        ? prev.resource_ids.filter((item) => item !== key)
        : [...prev.resource_ids, key],
    }));
    setZoneError('');
  };

  if (loading) return <AdminLoading />;

  return (
    <div className="page-content table-page">
      <PageHeader
        title={t('packages')}
        subtitle={t('packagesSubtitle')}
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <i className="bi bi-plus-circle me-2"></i>
            {t('addPackage')}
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
                <th>{t('baseTime')}</th>
                <th>{t('price')}</th>
                <th>{t('extension')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((pkg) => (
                <tr key={pkg.id}>
                  <td className="fw-semibold">
                    {pkg.name}
                    {pkg.starter && <span className="badge bg-light text-dark border ms-2">{t('sample')}</span>}
                    {pkg.book_whole && <span className="badge bg-light text-dark border ms-2">{t('booksWhole')}</span>}
                    {(pkg.questions || []).length > 0 && (
                      <div className="small text-muted">{t('bookingQuestions')}: {pkg.questions.length}</div>
                    )}
                  </td>
                  <td>{pkg.base_minutes} {t('minutesShort')}</td>
                  <td>{formatMoney(pkg.base_price)}</td>
                  <td>+{pkg.extension_minutes} {t('minutesShort')} / {formatMoney(pkg.extension_price)}</td>
                  <td className="text-end">
                    <button type="button" className="btn btn-sm btn-outline-secondary me-2" onClick={() => openEdit(pkg)}>{t('edit')}</button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => remove(pkg)}>{t('Delete')}</button>
                  </td>
                </tr>
              ))}
              {pageItems.length === 0 && (
                <tr><td colSpan={5} className="text-muted">{t('noPackages')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} label={t('packages')} />
      </div>

      {showModal && (
        <div
          className={`modal show d-block package-modal-backdrop${form.questions.length ? ' has-questions' : ''}`}
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
        >
          <div className={`modal-dialog modal-lg package-modal-dialog${form.questions.length ? ' has-questions' : ''}`}>
            <div className="modal-content">
              <form onSubmit={save}>
                <div className="modal-header">
                  <h5 className="modal-title">{editing ? t('editPackage') : t('addPackage')}</h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)} aria-label="Close"></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="package-name">{t('name')} *</label>
                      <input id="package-name" className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label" htmlFor="package-minutes">{t('baseMinutes')} *</label>
                      <input id="package-minutes" type="number" min="1" className="form-control" value={form.base_minutes} onChange={(e) => setForm({ ...form, base_minutes: e.target.value })} required />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label" htmlFor="package-price">{t('basePrice')} *</label>
                      <input id="package-price" type="number" min="0" step="0.01" className="form-control" value={form.base_price} onChange={(e) => setForm({ ...form, base_price: e.target.value })} required />
                    </div>
                    <div className="col-12">
                      <div className="package-number-row">
                        <div>
                          <label className="form-label" htmlFor="package-ext-min">{t('extensionMinutes')} *</label>
                          <input id="package-ext-min" type="number" min="1" className="form-control" value={form.extension_minutes} onChange={(e) => setForm({ ...form, extension_minutes: e.target.value })} required />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="package-ext-price">{t('extensionPrice')} *</label>
                          <input id="package-ext-price" type="number" min="0" step="0.01" className="form-control" value={form.extension_price} onChange={(e) => setForm({ ...form, extension_price: e.target.value })} required />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="package-grace">{t('graceMinutes')} *</label>
                          <input id="package-grace" type="number" min="0" className="form-control" value={form.grace_minutes} onChange={(e) => setForm({ ...form, grace_minutes: e.target.value })} required />
                        </div>
                        <div>
                          <label className="form-label text-nowrap" htmlFor="package-included">{t('includedPeople')} *</label>
                          <input id="package-included" type="number" min="1" className="form-control" value={form.included_people} onChange={(e) => setForm({ ...form, included_people: e.target.value })} required />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="package-extra">{t('extraPerson')}</label>
                          <input id="package-extra" type="number" min="0" step="0.01" className="form-control" value={form.price_per_extra_person} onChange={(e) => setForm({ ...form, price_per_extra_person: e.target.value })} required />
                        </div>
                      </div>
                    </div>
                    {collectAdvance && (
                      <div className="col-md-2">
                        <label className="form-label" htmlFor="package-advance">{t('advancePercent')}</label>
                        <input id="package-advance" type="number" min="0" max="100" className="form-control" value={form.advance_percent} onChange={(e) => setForm({ ...form, advance_percent: e.target.value })} required />
                      </div>
                    )}
                    <div className="col-12">
                      <div className="form-label">{term('resources')} *</div>
                      <div className="d-flex flex-wrap gap-2">
                        {resources.map((resource) => (
                          <label key={resource.id} className="form-check-label border rounded px-2 py-1">
                            <input
                              type="checkbox"
                              className="form-check-input me-1"
                              checked={form.resource_ids.includes(String(resource.id))}
                              onChange={() => toggleResource(resource.id)}
                            />
                            {resource.name}
                          </label>
                        ))}
                      </div>
                      {zoneError && <div className="text-danger small mt-1">{zoneError}</div>}
                    </div>
                    <div className="col-12">
                      <label className="form-check">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={form.book_whole}
                          onChange={(e) => setForm({ ...form, book_whole: e.target.checked })}
                        />
                        <span className="form-check-label">{t('bookWhole')}</span>
                      </label>
                      <p className="small text-muted mb-0">{t('bookWholeHelp')}</p>
                    </div>
                    <div className="col-12">
                      <div className="form-label">{t('bookingQuestions')}</div>
                      <p className="small text-muted mb-2">{t('bookingQuestionsHelp', { count: MAX_QUESTIONS })}</p>
                      {form.questions.map((question) => (
                        <div key={question.id} className="row g-2 align-items-end mb-2">
                          <div className="col-md-5">
                            <label className="form-label" htmlFor={`question-${question.id}`}>{t('questionLabel')}</label>
                            <input
                              id={`question-${question.id}`}
                              className="form-control"
                              value={question.label}
                              maxLength={80}
                              onChange={(e) => updateQuestion(question.id, { label: e.target.value })}
                              required
                            />
                          </div>
                          <div className="col-md-3">
                            <label className="form-label" htmlFor={`question-type-${question.id}`}>{t('answerType')}</label>
                            <select
                              id={`question-type-${question.id}`}
                              className="form-select"
                              value={question.type}
                              onChange={(e) => updateQuestion(question.id, { type: e.target.value })}
                            >
                              <option value="text">{t('questionText')}</option>
                              <option value="number">{t('questionNumber')}</option>
                              <option value="date">{t('questionDate')}</option>
                            </select>
                          </div>
                          <div className="col-md-2">
                            <label className="form-check mb-2">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                checked={question.required}
                                onChange={(e) => updateQuestion(question.id, { required: e.target.checked })}
                              />
                              <span className="form-check-label">{t('questionRequired')}</span>
                            </label>
                          </div>
                          <div className="col-md-2">
                            <button
                              type="button"
                              className="btn btn-outline-danger w-100"
                              onClick={() => setForm((prev) => ({
                                ...prev,
                                questions: prev.questions.filter((item) => item.id !== question.id),
                              }))}
                            >
                              {t('remove')}
                            </button>
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        disabled={form.questions.length >= MAX_QUESTIONS}
                        onClick={() => setForm((prev) => ({ ...prev, questions: [...prev.questions, newQuestion()] }))}
                      >
                        {t('addQuestion')}
                      </button>
                    </div>
                    <div className="col-12">
                      <label className="form-check">
                        <input type="checkbox" className="form-check-input" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                        <span className="form-check-label">{t('active')}</span>
                      </label>
                    </div>
                  </div>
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

export default Packages;
