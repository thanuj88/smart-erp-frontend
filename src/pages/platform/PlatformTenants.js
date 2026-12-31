import React, { useCallback, useEffect, useState } from 'react';
import { platformService } from '../../services';
import PaginationBar from '../../components/PaginationBar';
import { usePagination } from '../../hooks/usePagination';
import { useConfirm } from '../../contexts/ConfirmContext';
import BusinessTypePicker from '../../components/BusinessTypePicker';
import { VENUE_TYPES } from '../../config/venueTypes';

const emptyForm = () => ({
  name: '',
  slug: '',
  planCode: 'trial',
  businessType: 'retail',
  venueType: '',
  sellStock: false,
  adminEmail: '',
  adminPassword: '',
  adminFullName: '',
});

const PlatformTenants = () => {
  const [tenants, setTenants] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [showDeleted, setShowDeleted] = useState(false);
  const [processingTenantId, setProcessingTenantId] = useState(null);
  const { confirm } = useConfirm();

  const load = useCallback(async () => {
    const [t, p] = await Promise.all([
      platformService.listTenants(showDeleted),
      platformService.listPlans(),
    ]);
    setTenants(t);
    setPlans(p);
    setLoading(false);
  }, [showDeleted]);

  useEffect(() => {
    load().catch((e) => setError(e.response?.data?.error || 'Load failed'));
  }, [load]);

  const {
    page,
    setPage,
    pageItems,
    total,
    totalPages,
    pageSize,
  } = usePagination(tenants, { resetKey: showDeleted });

  const openCreate = () => {
    setForm(emptyForm());
    setError('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setForm(emptyForm());
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { sellStock, venueType, ...fields } = form;
      if (fields.businessType === 'booking' && !venueType) {
        setError('Choose the kind of venue.');
        return;
      }
      await platformService.createTenant({
        ...fields,
        venueType: fields.businessType === 'booking' ? venueType : undefined,
        enabledModules: fields.businessType === 'booking' && sellStock ? ['inventory'] : [],
      });
      closeModal();
      await load();
      setMessage('Tenant created.');
    } catch (err) {
      setError(err.response?.data?.error || 'Create failed');
    }
  };

  const changePlan = async (tenantId, planCode) => {
    try {
      await platformService.assignTenantPlan(tenantId, planCode);
      await load();
      setMessage('Plan updated.');
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed');
    }
  };

  const deleteTenant = async (tenant) => {
    const ok = await confirm({
      title: 'Delete tenant',
      message: `Delete ${tenant.name}? This blocks sign-in and hides it from the default list. Business data is retained, and you can restore the tenant later.`,
      confirmLabel: 'Delete tenant',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;

    setProcessingTenantId(String(tenant.id));
    setError('');
    setMessage('');
    try {
      await platformService.deleteTenant(tenant.id);
      await load();
      setMessage(`${tenant.name} was deleted. Its data has been retained.`);
    } catch (err) {
      setError(err.response?.data?.error || 'Delete failed');
    } finally {
      setProcessingTenantId(null);
    }
  };

  const restoreTenant = async (tenant) => {
    const ok = await confirm({
      title: 'Restore tenant',
      message: `Restore ${tenant.name}? Its existing business data and user accounts will become available again.`,
      confirmLabel: 'Restore tenant',
      cancelLabel: 'Cancel',
      variant: 'primary',
    });
    if (!ok) return;

    setProcessingTenantId(String(tenant.id));
    setError('');
    setMessage('');
    try {
      await platformService.updateTenantStatus(tenant.id, 'active');
      await load();
      setMessage(`${tenant.name} was restored. Existing users can sign in again.`);
    } catch (err) {
      setError(err.response?.data?.error || 'Restore failed');
    } finally {
      setProcessingTenantId(null);
    }
  };

  const changeType = async (tenant, businessType, sellStock, venueType, confirmed = false) => {
    const enabledModules = businessType === 'booking' && sellStock ? ['inventory'] : [];
    try {
      await platformService.updateBusinessType(tenant.id, {
        businessType,
        venueType: businessType === 'booking' ? venueType || null : null,
        enabledModules,
        confirm: confirmed,
      });
      await load();
      setMessage('Business type updated.');
    } catch (err) {
      if (err.response?.status === 409 && !confirmed) {
        const count = err.response.data?.saleCount || 0;
        const ok = await confirm({
          title: 'Change business type',
          message: `This shop already has ${count} sale${count === 1 ? '' : 's'}. Changing the type hides screens and their data. Continue?`,
          confirmLabel: 'Change type',
          cancelLabel: 'Cancel',
          variant: 'danger',
        });
        if (ok) return changeType(tenant, businessType, sellStock, venueType, true);
        return;
      }
      setError(err.response?.data?.error || 'Update failed');
    }
  };

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="page-content table-page">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <h1 className="h3 mb-0">Tenants</h1>
        <div className="d-flex flex-wrap align-items-center gap-3">
          <div className="form-check form-switch mb-0">
            <input
              id="showDeletedTenants"
              className="form-check-input"
              type="checkbox"
              checked={showDeleted}
              onChange={(event) => setShowDeleted(event.target.checked)}
            />
            <label className="form-check-label" htmlFor="showDeletedTenants">
              Show deleted tenants
            </label>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <i className="bi bi-plus-circle me-2"></i>
            Create tenant
          </button>
        </div>
      </div>

      {message && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          {message}
          <button type="button" className="btn-close" onClick={() => setMessage('')} aria-label="Close"></button>
        </div>
      )}
      {error && !showModal && (
        <div className="alert alert-danger alert-dismissible fade show" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError('')} aria-label="Close"></button>
        </div>
      )}

      <div className="card table-panel">
        <div className="table-responsive">
          <table className="table table-hover admin-table mb-0">
            <thead className="table-light">
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Type</th>
                <th>Venue</th>
                <th>Status</th>
                <th>Plan</th>
                <th>Users</th>
                <th>Assign plan</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((t) => {
                const isDeleted = String(t.status).toLowerCase() === 'deleted';
                return (
                  <tr key={t.id}>
                    <td className="fw-semibold">{t.name}</td>
                    <td><code>{t.slug}</code></td>
                    <td>
                      <select
                        className="form-select form-select-sm mb-1"
                        value={t.business_type || 'retail'}
                        aria-label={`Business type for ${t.name}`}
                        disabled={isDeleted}
                        onChange={(e) => changeType(t, e.target.value, (t.enabled_modules || []).includes('inventory'), '')}
                      >
                        <option value="retail">Retail</option>
                        <option value="booking">Booking</option>
                      </select>
                      {(t.business_type || 'retail') === 'booking' && (
                        <label className="form-check small mb-0">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            disabled={isDeleted}
                            checked={(t.enabled_modules || []).includes('inventory')}
                            onChange={(e) => changeType(t, 'booking', e.target.checked, t.venue_type || '')}
                          />
                          <span className="form-check-label">Stock items</span>
                        </label>
                      )}
                    </td>
                    <td>
                      {(t.business_type || 'retail') === 'booking' ? (
                        <select
                          className="form-select form-select-sm"
                          value={t.venue_type || ''}
                          aria-label={`Venue type for ${t.name}`}
                          disabled={isDeleted}
                          onChange={(e) => changeType(t, 'booking', (t.enabled_modules || []).includes('inventory'), e.target.value)}
                        >
                          <option value="">General booking</option>
                          {VENUE_TYPES.map((venue) => (
                            <option key={venue.key} value={venue.key}>{venue.label}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${String(t.status).toLowerCase() === 'active' ? 'bg-success' : 'bg-secondary'}`}>
                        {t.status}
                      </span>
                    </td>
                    <td>{t.plan_code || '-'}</td>
                    <td>{t.user_count}</td>
                    <td>
                      <select
                        className="form-select form-select-sm"
                        defaultValue={t.plan_code || 'trial'}
                        disabled={isDeleted}
                        onChange={(e) => changePlan(t.id, e.target.value)}
                      >
                        {plans.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {isDeleted ? (
                        <button
                          type="button"
                          className="btn btn-outline-success btn-sm"
                          aria-label={`Restore ${t.name}`}
                          disabled={processingTenantId === String(t.id)}
                          onClick={() => restoreTenant(t)}
                        >
                          {processingTenantId === String(t.id) ? 'Restoring...' : 'Restore'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          aria-label={`Delete ${t.name}`}
                          disabled={Number(t.id) === 0 || processingTenantId === String(t.id)}
                          onClick={() => deleteTenant(t)}
                        >
                          {processingTenantId === String(t.id) ? 'Deleting...' : 'Delete'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={pageSize}
          onPageChange={setPage}
          label="tenants"
        />
      </div>

      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Create tenant</h5>
                <button type="button" className="btn-close" onClick={closeModal} aria-label="Close"></button>
              </div>
              <form onSubmit={submit}>
                <div className="modal-body">
                  {error && <div className="alert alert-danger py-2">{error}</div>}
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label htmlFor="tenantName" className="form-label fw-semibold">Business name</label>
                      <input
                        id="tenantName"
                        className="form-control"
                        placeholder="Store name"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        required
                        autoFocus
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="tenantSlug" className="form-label fw-semibold">Slug</label>
                      <input
                        id="tenantSlug"
                        className="form-control"
                        placeholder="Optional - auto-generated from name"
                        value={form.slug}
                        onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <BusinessTypePicker
                        idPrefix="tenant"
                        businessType={form.businessType}
                        venueType={form.venueType}
                        onChange={(next) => setForm({ ...form, ...next })}
                      />
                    </div>
                    {form.businessType === 'booking' && (
                      <div className="col-12">
                        <label className="form-check">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={form.sellStock}
                            onChange={(e) => setForm({ ...form, sellStock: e.target.checked })}
                          />
                          <span className="form-check-label">Also sell stock items (drinks, snacks, socks) at the same till</span>
                        </label>
                      </div>
                    )}
                    <div className="col-md-6">
                      <label htmlFor="planCode" className="form-label fw-semibold">Plan</label>
                      <select
                        id="planCode"
                        className="form-select"
                        value={form.planCode}
                        onChange={(e) => setForm({ ...form, planCode: e.target.value })}
                      >
                        {plans.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="adminEmail" className="form-label fw-semibold">Admin email</label>
                      <input
                        id="adminEmail"
                        className="form-control"
                        type="email"
                        placeholder="admin@store.com"
                        value={form.adminEmail}
                        onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="adminPassword" className="form-label fw-semibold">Admin password</label>
                      <input
                        id="adminPassword"
                        className="form-control"
                        type="password"
                        placeholder="Min. 8 characters"
                        value={form.adminPassword}
                        onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                        required
                        minLength={8}
                      />
                    </div>
                    <div className="col-12">
                      <label htmlFor="adminFullName" className="form-label fw-semibold">Admin full name</label>
                      <input
                        id="adminFullName"
                        className="form-control"
                        placeholder="Optional"
                        value={form.adminFullName}
                        onChange={(e) => setForm({ ...form, adminFullName: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" onClick={closeModal}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Create tenant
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

export default PlatformTenants;
