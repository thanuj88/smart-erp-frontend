import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { expenseService } from '../services';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../contexts/TenantSettingsContext';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import { useConfirm } from '../contexts/ConfirmContext';
import PaginationBar from '../components/PaginationBar';
import ExportButton from '../components/ExportButton';
import { usePagination } from '../hooks/usePagination';
import { PERMISSIONS } from '../services';

const BUILTIN_LABELS = {
  rent: 'expenseRent',
  electricity: 'expenseElectricity',
  miscellaneous: 'expenseMiscellaneous',
};

const DEFAULT_CATEGORIES = [
  { id: 'rent', name: 'Rent', built_in: true },
  { id: 'electricity', name: 'Electricity', built_in: true },
  { id: 'miscellaneous', name: 'Miscellaneous', built_in: true },
];

const todayLocal = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

const emptyForm = () => ({
  category: 'rent',
  amount: '',
  expense_date: todayLocal(),
  note: '',
});

function Expenses() {
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const { formatMoney } = useCurrency();
  const { user, isAdmin, hasPermission } = useAuth();
  const canWrite = isAdmin || hasPermission(PERMISSIONS.SALES_CREATE);
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [editing, setEditing] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filterCategory, setFilterCategory] = useState('');

  const loadExpenses = async () => {
    try {
      setLoading(true);
      const [data, categoryRows] = await Promise.all([
        expenseService.getAll(),
        expenseService.getCategories().catch(() => DEFAULT_CATEGORIES),
      ]);
      setExpenses(Array.isArray(data) ? data : []);
      setCategories(Array.isArray(categoryRows) && categoryRows.length ? categoryRows : DEFAULT_CATEGORIES);
    } catch (err) {
      setError(err.response?.data?.error || t('expensesLoadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
    // Load once on mount; later reloads happen after save/delete.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(
    () => (filterCategory ? expenses.filter((row) => row.category === filterCategory) : expenses),
    [expenses, filterCategory]
  );

  const monthTotal = useMemo(() => {
    const prefix = todayLocal().slice(0, 7);
    return expenses
      .filter((row) => String(row.expense_date || '').startsWith(prefix))
      .reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  }, [expenses]);

  const {
    page,
    setPage,
    pageItems,
    total,
    totalPages,
    pageSize,
  } = usePagination(filtered);

  const canChange = (expense) =>
    isAdmin || String(expense.recorded_by) === String(user?.id);

  const closeModal = () => {
    setShowModal(false);
    setEditing(null);
    setFormData(emptyForm());
  };

  const closeCategoryModal = () => {
    setShowCategoryModal(false);
    setCategoryName('');
  };

  const openCreate = () => {
    setEditing(null);
    setFormData({ ...emptyForm(), category: categories[0]?.id || 'rent' });
    setShowModal(true);
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const created = await expenseService.createCategory({ name: categoryName });
      setSuccess(t('expenseCategoryCreated'));
      closeCategoryModal();
      await loadExpenses();
      if (created?.id) {
        setFormData((prev) => ({ ...prev, category: created.id }));
      }
    } catch (err) {
      setError(err.response?.data?.error || t('expenseCategorySaveFailed'));
    }
  };

  const openEdit = (expense) => {
    setEditing(expense);
    setFormData({
      category: expense.category || 'miscellaneous',
      amount: expense.amount ?? '',
      expense_date: String(expense.expense_date || todayLocal()).slice(0, 10),
      note: expense.note || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const payload = {
        category: formData.category,
        amount: Number(formData.amount),
        expense_date: formData.expense_date,
        note: formData.note,
      };
      if (editing) {
        await expenseService.update(editing.id, payload);
        setSuccess(t('expenseUpdated'));
      } else {
        await expenseService.create(payload);
        setSuccess(t('expenseCreated'));
      }
      closeModal();
      await loadExpenses();
    } catch (err) {
      setError(err.response?.data?.error || t('expenseSaveFailed'));
    }
  };

  const handleDelete = async (expense) => {
    const ok = await confirm({
      title: t('deleteExpense'),
      message: t('deleteExpenseConfirm'),
      confirmLabel: t('Delete'),
      cancelLabel: t('Cancel'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await expenseService.delete(expense.id);
      setSuccess(t('expenseDeleted'));
      await loadExpenses();
    } catch (err) {
      setError(err.response?.data?.error || t('expenseDeleteFailed'));
    }
  };

  const categoryLabel = (category) => {
    const match = categories.find((item) => item.id === category);
    if (match?.built_in && BUILTIN_LABELS[match.id]) return t(BUILTIN_LABELS[match.id]);
    return match?.name || category;
  };

  if (loading) {
    return <AdminLoading message={t('expensesLoading')} />;
  }

  return (
    <div className="container-fluid matte-page admin-page table-page">
      <PageHeader
        title={t('expenses')}
        subtitle={t('expensesSubtitle')}
        actions={
          <>
            <ExportButton type="expenses" />
            {isAdmin && (
              <button type="button" onClick={() => setShowCategoryModal(true)} className="btn btn-outline-primary">
                <i className="bi bi-tags me-2"></i>
                {t('addExpenseCategory')}
              </button>
            )}
            {canWrite ? (
              <button type="button" onClick={openCreate} className="btn btn-primary">
                <i className="bi bi-plus-circle me-2"></i>
                {t('addExpense')}
              </button>
            ) : null}
          </>
        }
      />

      <AdminAlerts
        success={success}
        error={error}
        onClearSuccess={() => setSuccess('')}
        onClearError={() => setError('')}
      />

      <div className="row g-3 mb-3">
        <div className="col-12 col-md-4">
          <div className="metric-card metric-orange">
            <div className="metric-info">
              <small>{t('expensesThisMonth')}</small>
              <h3>{formatMoney(monthTotal)}</h3>
              <div className="metric-sub">{t('expensesThisMonthHelp')}</div>
            </div>
            <div className="metric-icon">
              <i className="bi bi-wallet2 fs-4"></i>
            </div>
          </div>
        </div>
      </div>

      <div className="card table-panel">
        <div className="card-body p-0">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 pt-3 pb-2">
            <div className="d-flex align-items-baseline gap-2">
              <h5 className="card-title mb-0">{t('expenseHistory')}</h5>
              <span className="text-muted small">{filtered.length}</span>
            </div>
            <select
              className="form-select form-select-sm"
              style={{ maxWidth: 220 }}
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setPage(1);
              }}
              aria-label={t('expenseCategory')}
            >
              <option value="">{t('allExpenseCategories')}</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {categoryLabel(item.id)}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-5">
              <i className="bi bi-wallet2 text-muted mb-3 d-block" style={{ fontSize: 48 }}></i>
              <h5 className="text-muted">{t('noExpenses')}</h5>
              <p className="text-muted mb-0">{t('noExpensesHelp')}</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover admin-table mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="border-0 fw-semibold">{t('expenseDate')}</th>
                    <th className="border-0 fw-semibold">{t('expenseCategory')}</th>
                    <th className="border-0 fw-semibold">{t('amount')}</th>
                    <th className="border-0 fw-semibold">{t('note')}</th>
                    <th className="border-0 fw-semibold">{t('recordedBy')}</th>
                    {canWrite && <th className="border-0 fw-semibold">{t('Actions')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((expense) => (
                    <tr key={expense.id}>
                      <td>{expense.expense_date || '-'}</td>
                      <td className="fw-semibold">{categoryLabel(expense.category)}</td>
                      <td>{formatMoney(expense.amount)}</td>
                      <td className="text-muted">{expense.note || '-'}</td>
                      <td>{expense.recorded_by_name || '-'}</td>
                      {canWrite && (
                        <td>
                          {canChange(expense) ? (
                            <div className="btn-group">
                              <button
                                type="button"
                                onClick={() => openEdit(expense)}
                                className="btn btn-outline-primary btn-sm"
                                title={t('Edit')}
                              >
                                <i className="bi bi-pencil"></i>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(expense)}
                                className="btn btn-outline-danger btn-sm"
                                title={t('Delete')}
                              >
                                <i className="bi bi-trash"></i>
                              </button>
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationBar
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      </div>

      {showCategoryModal && (
        <div className="modal show d-block" tabIndex="-1" role="dialog" style={{ background: 'rgba(0,0,0,0.4)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={handleCreateCategory}>
              <div className="modal-header">
                <h5 className="modal-title">{t('addExpenseCategory')}</h5>
                <button type="button" className="btn-close" onClick={closeCategoryModal} aria-label={t('Cancel')}></button>
              </div>
              <div className="modal-body">
                <p className="text-muted small">{t('addExpenseCategoryHelp')}</p>
                <label className="form-label" htmlFor="expense-category-name">{t('expenseCategoryName')}</label>
                <input
                  id="expense-category-name"
                  type="text"
                  maxLength={40}
                  className="form-control"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  required
                  autoFocus
                />
                <div className="mt-3">
                  <div className="small text-muted mb-2">{t('expenseCategories')}</div>
                  <div className="d-flex flex-wrap gap-2">
                    {categories.map((item) => (
                      <span key={item.id} className="badge text-bg-light border">
                        {categoryLabel(item.id)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={closeCategoryModal}>
                  {t('Cancel')}
                </button>
                <button type="submit" className="btn btn-primary">
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showModal && (
        <div className="modal show d-block" tabIndex="-1" role="dialog" style={{ background: 'rgba(0,0,0,0.4)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={handleSubmit}>
              <div className="modal-header">
                <h5 className="modal-title">{editing ? t('editExpense') : t('addExpense')}</h5>
                <button type="button" className="btn-close" onClick={closeModal} aria-label={t('Cancel')}></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label" htmlFor="expense-category">{t('expenseCategory')}</label>
                  <select
                    id="expense-category"
                    className="form-select"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    required
                  >
                    {categories.map((item) => (
                      <option key={item.id} value={item.id}>
                        {categoryLabel(item.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label" htmlFor="expense-amount">{t('amount')}</label>
                  <input
                    id="expense-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="form-control"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label" htmlFor="expense-date">{t('expenseDate')}</label>
                  <input
                    id="expense-date"
                    type="date"
                    className="form-control"
                    value={formData.expense_date}
                    onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
                    required
                  />
                </div>
                <div className="mb-0">
                  <label className="form-label" htmlFor="expense-note">{t('note')}</label>
                  <input
                    id="expense-note"
                    type="text"
                    maxLength={200}
                    className="form-control"
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={closeModal}>
                  {t('Cancel')}
                </button>
                <button type="submit" className="btn btn-primary">
                    {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Expenses;
