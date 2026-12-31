import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { platformService } from '../../services';
import PaginationBar from '../../components/PaginationBar';
import { usePagination } from '../../hooks/usePagination';
import { PLAN_FEATURE_KEYS } from '../../utils/planFeatures';

const emptyForm = () => ({
  code: '',
  name: '',
  description: '',
  priceMonthly: '',
  maxUsers: '',
  maxResources: '',
  maxTellers: '',
  maxManagers: '',
  maxAccountants: '',
  features: [],
});

const parseLimit = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const formatLimit = (value) => (value === null || value === undefined ? '∞' : value);

const formatRs = (value) => `Rs ${Number(value || 0).toLocaleString()}`;

const FEATURE_LABEL_KEYS = {
  installments: 'planFeatureInstallments',
  promotions: 'planFeaturePromotions',
  expenses: 'planFeatureExpenses',
  profitReports: 'planFeatureProfitReports',
  activityLog: 'planFeatureActivityLog',
  approvals: 'planFeatureApprovals',
  accountantRole: 'planFeatureAccountantRole',
  eventBookings: 'planFeatureEventBookings',
  bookingStock: 'planFeatureBookingStock',
};

const PlatformPlans = () => {
  const { t } = useTranslation();
  const [plans, setPlans] = useState([]);
  const [catalog, setCatalog] = useState(PLAN_FEATURE_KEYS.map((key) => ({ key })));
  const [form, setForm] = useState(emptyForm());
  const [editingCode, setEditingCode] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => platformService.listPlans().then(setPlans);

  useEffect(() => {
    load().catch(() => setError(t('planLoadFailed')));
    platformService.listFeatures()
      .then((items) => {
        if (Array.isArray(items) && items.length) setCatalog(items);
      })
      .catch(() => {});
  }, [t]);

  const {
    page,
    setPage,
    pageItems,
    total,
    totalPages,
    pageSize,
  } = usePagination(plans);

  const openCreate = () => {
    setEditingCode(null);
    setForm(emptyForm());
    setError('');
    setShowModal(true);
  };

  const openEdit = (plan) => {
    setEditingCode(plan.code);
    setForm({
      code: plan.code,
      name: plan.name || '',
      description: plan.description || '',
      priceMonthly: plan.price_monthly ?? '',
      maxUsers: plan.max_users ?? '',
      maxResources: plan.max_resources ?? '',
      maxTellers: plan.max_tellers ?? '',
      maxManagers: plan.max_managers ?? '',
      maxAccountants: plan.max_accountants ?? '',
      features: Array.isArray(plan.features) ? [...plan.features] : [],
    });
    setError('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingCode(null);
    setForm(emptyForm());
    setError('');
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const toggleFeature = (key) => {
    setForm((prev) => {
      const has = prev.features.includes(key);
      return {
        ...prev,
        features: has ? prev.features.filter((item) => item !== key) : [...prev.features, key],
      };
    });
  };

  const buildPayload = () => ({
    code: form.code.trim(),
    name: form.name.trim(),
    description: form.description.trim() || null,
    priceMonthly: parseFloat(form.priceMonthly) || 0,
    maxUsers: parseLimit(form.maxUsers),
    maxResources: parseLimit(form.maxResources),
    maxTellers: parseLimit(form.maxTellers),
    maxManagers: parseLimit(form.maxManagers),
    maxAccountants: parseLimit(form.maxAccountants),
    features: form.features,
  });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = buildPayload();
      if (!payload.code || !payload.name) {
        setError(t('planCodeNameRequired'));
        return;
      }
      if (editingCode) {
        await platformService.updatePlan(editingCode, payload);
        setMessage(t('planUpdated'));
      } else {
        await platformService.createPlan(payload);
        setMessage(t('planCreated'));
      }
      closeModal();
      await load();
    } catch (err) {
      setError(err.response?.data?.error || t('planSaveFailed'));
    }
  };

  const featureSummary = (plan) => {
    const keys = Array.isArray(plan.features) ? plan.features : [];
    if (!keys.length) return t('planFeaturesAll');
    return keys.map((key) => t(FEATURE_LABEL_KEYS[key] || key)).join(', ');
  };

  return (
    <div className="page-content table-page">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <h1 className="h3 mb-0">{t('saasPlans')}</h1>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <i className="bi bi-plus-circle me-2"></i>
          {t('planAdd')}
        </button>
      </div>

      {message && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          {message}
          <button type="button" className="btn-close" onClick={() => setMessage('')} aria-label="Close"></button>
        </div>
      )}

      <div className="card table-panel">
        <div className="table-responsive">
          <table className="table table-hover admin-table mb-0">
            <thead className="table-light">
              <tr>
                <th>{t('planCode')}</th>
                <th>{t('planName')}</th>
                <th>{t('planPriceMonthly')}</th>
                <th>{t('planMaxUsers')}</th>
                <th>{t('planMaxResources')}</th>
                <th>{t('planMaxTellers')}</th>
                <th>{t('planMaxManagers')}</th>
                <th>{t('planMaxAccountants')}</th>
                <th>{t('planFeatures')}</th>
                <th>{t('description')}</th>
                <th className="text-end">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr key={p.code}>
                  <td><code>{p.code}</code></td>
                  <td className="fw-semibold">{p.name}</td>
                  <td>{formatRs(p.price_monthly)}</td>
                  <td>{formatLimit(p.max_users)}</td>
                  <td>{formatLimit(p.max_resources)}</td>
                  <td>{formatLimit(p.max_tellers)}</td>
                  <td>{formatLimit(p.max_managers)}</td>
                  <td>{formatLimit(p.max_accountants)}</td>
                  <td className="text-muted">{featureSummary(p)}</td>
                  <td className="text-muted">{p.description || '-'}</td>
                  <td className="text-end">
                    <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => openEdit(p)}>
                      {t('edit')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={pageSize}
          onPageChange={setPage}
          label={t('plans')}
        />
      </div>

      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">{editingCode ? t('planEdit') : t('planCreate')}</h5>
                <button type="button" className="btn-close" onClick={closeModal} aria-label="Close"></button>
              </div>
              <form onSubmit={submit}>
                <div className="modal-body">
                  {error && <div className="alert alert-danger py-2">{error}</div>}
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label htmlFor="planCode" className="form-label fw-semibold">{t('planCode')}</label>
                      <input
                        id="planCode"
                        name="code"
                        className="form-control"
                        value={form.code}
                        onChange={handleChange}
                        required
                        disabled={!!editingCode}
                        placeholder={t('planCodePlaceholder')}
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="planName" className="form-label fw-semibold">{t('planName')}</label>
                      <input
                        id="planName"
                        name="name"
                        className="form-control"
                        value={form.name}
                        onChange={handleChange}
                        required
                        placeholder={t('planNamePlaceholder')}
                      />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="priceMonthly" className="form-label fw-semibold">{t('planPriceMonthlyRs')}</label>
                      <input
                        id="priceMonthly"
                        name="priceMonthly"
                        type="number"
                        min="0"
                        step="0.01"
                        className="form-control"
                        value={form.priceMonthly}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="maxUsers" className="form-label fw-semibold">{t('planMaxUsers')}</label>
                      <input
                        id="maxUsers"
                        name="maxUsers"
                        type="number"
                        min="0"
                        className="form-control"
                        value={form.maxUsers}
                        onChange={handleChange}
                        placeholder={t('planUnlimited')}
                      />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="maxResources" className="form-label fw-semibold">{t('planMaxResources')}</label>
                      <input
                        id="maxResources"
                        name="maxResources"
                        type="number"
                        min="0"
                        className="form-control"
                        value={form.maxResources}
                        onChange={handleChange}
                        placeholder={t('planUnlimited')}
                      />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="maxTellers" className="form-label fw-semibold">{t('planMaxTellers')}</label>
                      <input
                        id="maxTellers"
                        name="maxTellers"
                        type="number"
                        min="0"
                        className="form-control"
                        value={form.maxTellers}
                        onChange={handleChange}
                        placeholder={t('planUnlimited')}
                      />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="maxManagers" className="form-label fw-semibold">{t('planMaxManagers')}</label>
                      <input
                        id="maxManagers"
                        name="maxManagers"
                        type="number"
                        min="0"
                        className="form-control"
                        value={form.maxManagers}
                        onChange={handleChange}
                        placeholder={t('planUnlimited')}
                      />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="maxAccountants" className="form-label fw-semibold">{t('planMaxAccountants')}</label>
                      <input
                        id="maxAccountants"
                        name="maxAccountants"
                        type="number"
                        min="0"
                        className="form-control"
                        value={form.maxAccountants}
                        onChange={handleChange}
                        placeholder={t('planUnlimited')}
                      />
                    </div>
                    <div className="col-12">
                      <label htmlFor="description" className="form-label fw-semibold">{t('description')}</label>
                      <input
                        id="description"
                        name="description"
                        className="form-control"
                        value={form.description}
                        onChange={handleChange}
                        placeholder={t('planDescriptionPlaceholder')}
                      />
                    </div>
                    <div className="col-12">
                      <div className="form-label fw-semibold">{t('planFeatures')}</div>
                      <div className="row g-2">
                        {catalog.map((item) => {
                          const key = item.key;
                          return (
                            <div className="col-md-4" key={key}>
                              <div className="form-check">
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  id={`plan-feature-${key}`}
                                  checked={form.features.includes(key)}
                                  onChange={() => toggleFeature(key)}
                                />
                                <label className="form-check-label" htmlFor={`plan-feature-${key}`}>
                                  {t(FEATURE_LABEL_KEYS[key] || key)}
                                </label>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <p className="form-text mb-0">{t('planFeaturesHelp')}</p>
                    </div>
                    <div className="col-12">
                      <p className="form-text mb-0">{t('planLimitsHelp')}</p>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" onClick={closeModal}>
                    {t('cancel')}
                  </button>
                  <button type="submit" className="btn btn-primary">
                    {editingCode ? t('planSaveChanges') : t('planCreate')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlatformPlans;
