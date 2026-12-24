import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { categoryService } from '../services';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import AdminLoading from '../components/AdminLoading';
import CategoryIcon from '../components/CategoryIcon';
import {
  DEFAULT_CATEGORY_ICON,
  filterCategoryIcons,
  isBsIconName,
} from '../config/categoryIcons';
import { useConfirm } from '../contexts/ConfirmContext';
import PaginationBar from '../components/PaginationBar';
import { usePagination } from '../hooks/usePagination';
import './Categories.css';

function Categories() {
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [iconSearch, setIconSearch] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    icon: DEFAULT_CATEGORY_ICON,
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const data = await categoryService.getAll();
      setCategories(data);
    } catch (err) {
      setError(t('Failed to load categories'));
      console.error('Error fetching categories:', err);
    } finally {
      setLoading(false);
    }
  };

  const normalizeIcon = (icon) => (isBsIconName(icon) ? icon : DEFAULT_CATEGORY_ICON);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      const payload = { ...formData, icon: normalizeIcon(formData.icon) };
      if (editingCategory) {
        await categoryService.update(editingCategory.id, payload);
        setSuccess(t('Category updated successfully'));
      } else {
        await categoryService.create(payload);
        setSuccess(t('Category created successfully'));
      }

      await fetchCategories();
      handleCloseModal();
    } catch (err) {
      setError(err.response?.data?.message || t('Failed to save category'));
      console.error('Error saving category:', err);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: t('Delete category'),
      message: t('Are you sure you want to delete this category?'),
      confirmLabel: t('Delete'),
      cancelLabel: t('Cancel'),
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await categoryService.delete(id);
      setSuccess(t('Category deleted successfully'));
      await fetchCategories();
    } catch (err) {
      setError(err.response?.data?.message || t('Failed to delete category'));
      console.error('Error deleting category:', err);
    }
  };

  const {
    page,
    setPage,
    pageItems,
    total,
    totalPages,
    pageSize,
  } = usePagination(categories);

  const handleEdit = (category) => {
    setEditingCategory(category);
    setFormData({
      name: category.name,
      description: category.description || '',
      icon: normalizeIcon(category.icon),
    });
    setShowModal(true);
  };

  const handleAddNew = () => {
    setEditingCategory(null);
    setFormData({
      name: '',
      description: '',
      icon: DEFAULT_CATEGORY_ICON,
    });
    setShowModal(true);
  };

  const filteredIcons = useMemo(() => filterCategoryIcons(iconSearch), [iconSearch]);

  const handleCloseModal = () => {
    setShowModal(false);
    setShowIconPicker(false);
    setIconSearch('');
    setEditingCategory(null);
    setFormData({
      name: '',
      description: '',
      icon: DEFAULT_CATEGORY_ICON,
    });
  };

  const selectIcon = (icon) => {
    setFormData({ ...formData, icon });
    setShowIconPicker(false);
  };

  if (loading) {
    return <AdminLoading message={t('Loading categories...')} />;
  }

  return (
    <div className="container-fluid matte-page admin-page table-page">
      <PageHeader
        title={t('Category Management')}
        subtitle={t('Manage categories in one place.')}
        actions={
          <button type="button" onClick={handleAddNew} className="btn btn-primary">
            <i className="bi bi-plus-circle me-2"></i>
            {t('Add Category')}
          </button>
        }
      />

      <AdminAlerts
        success={success}
        error={error}
        onClearSuccess={() => setSuccess('')}
        onClearError={() => setError('')}
      />

      <div className="card table-panel">
        <div className="card-body p-0">
          {categories.length === 0 ? (
            <div className="categories-empty py-5">
              <CategoryIcon name={DEFAULT_CATEGORY_ICON} size={48} className="text-muted mb-3" />
              <h5 className="text-muted">{t('No categories found')}</h5>
              <p className="text-muted mb-0">{t('Add your first category to get started!')}</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover admin-table mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="border-0 fw-semibold" style={{ width: 72 }}>
                      {t('Icon')}
                    </th>
                    <th className="border-0 fw-semibold">{t('Category')}</th>
                    <th className="border-0 fw-semibold">{t('Description')}</th>
                    <th className="border-0 fw-semibold">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((category) => (
                    <tr key={category.id}>
                      <td className="text-center">
                        <CategoryIcon
                          name={normalizeIcon(category.icon)}
                          size={24}
                          className="category-icon-cell"
                        />
                      </td>
                      <td className="fw-semibold">{category.name}</td>
                      <td className="text-muted">{category.description || '-'}</td>
                      <td>
                        <div className="btn-group">
                          <button
                            type="button"
                            onClick={() => handleEdit(category)}
                            className="btn btn-outline-primary btn-sm"
                            title={t('Edit')}
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(category.id)}
                            className="btn btn-outline-danger btn-sm"
                            title={t('Delete')}
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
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
            label={t('categories')}
          />
        </div>
      </div>

      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="bi bi-tags me-2"></i>
                  {editingCategory ? t('Edit Category') : t('Add New Category')}
                </h5>
                <button type="button" className="btn-close" onClick={handleCloseModal}></button>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-semibold">{t('Icon')}</label>
                    <button
                      type="button"
                      onClick={() => setShowIconPicker(!showIconPicker)}
                      className="btn btn-outline-secondary w-100 py-3 d-flex flex-column align-items-center category-icon-preview-btn"
                    >
                      <CategoryIcon name={formData.icon} size={32} className="category-icon-preview" />
                      <span className="small text-muted">{t('Change Icon')}</span>
                    </button>
                    {showIconPicker && (
                      <div className="category-icon-picker border rounded p-3 mt-2">
                        <input
                          type="search"
                          className="form-control form-control-sm mb-2"
                          placeholder={t('Search icons...')}
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          aria-label={t('Search icons')}
                        />
                        <div className="category-icon-picker-grid">
                          {filteredIcons.map((icon) => (
                            <button
                              key={icon}
                              type="button"
                              onClick={() => selectIcon(icon)}
                              className={`btn btn-sm category-icon-picker-btn ${
                                formData.icon === icon ? 'btn-primary' : 'btn-light'
                              }`}
                              title={icon}
                            >
                              <CategoryIcon name={icon} size={20} />
                            </button>
                          ))}
                        </div>
                        {filteredIcons.length === 0 && (
                          <p className="text-muted small text-center mb-0 mt-2">{t('No icons match your search')}</p>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="mb-3">
                    <label htmlFor="cat-name" className="form-label fw-semibold">
                      {t('Category Name')} *
                    </label>
                    <input
                      id="cat-name"
                      type="text"
                      className="form-control"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder={t('e.g., Electronics, Clothing, Food')}
                      required
                    />
                  </div>
                  <div className="mb-0">
                    <label htmlFor="cat-desc" className="form-label fw-semibold">
                      {t('Description')}
                    </label>
                    <textarea
                      id="cat-desc"
                      className="form-control"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      rows={3}
                      placeholder={t('Optional description for this category')}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>
                    {t('Cancel')}
                  </button>
                  <button type="submit" className="btn btn-primary">
                    <i className="bi bi-check-circle me-2"></i>
                    {editingCategory ? t('Update Category') : t('Create Category')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Categories;
