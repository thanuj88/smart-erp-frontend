import React, { useState, useEffect } from 'react';
import { itemService, categoryService, PERMISSIONS } from '../services';
import { useAuth } from '../contexts/AuthContext';
import PaginationBar from '../components/PaginationBar';
import ExportButton from '../components/ExportButton';
import { usePagination } from '../hooks/usePagination';
import ProductThumbnail from '../components/ProductThumbnail';
import ProductImageField from '../components/ProductImageField';
import CategoryFormModal from '../components/CategoryFormModal';
import '../components/ProductThumbnail.css';
import { resolveProductImageUrl } from '../utils/productImage';
import { useCurrency } from '../contexts/TenantSettingsContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useTranslation } from 'react-i18next';

const Inventory = () => {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  // Same gate as item create, update, and delete. View-only roles such as accountant stay read-only.
  const canManage = hasPermission([
    PERMISSIONS.INVENTORY_MANAGE,
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);
  const { formatMoney, symbol, settings } = useCurrency();
  const { confirm } = useConfirm();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    buyingPrice: '',
    sellingPrice: '',
    quantity: '',
    returnQuantity: '',
    category: '',
    categoryId: '',
    image: null,
  });
  const [imagePreview, setImagePreview] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [releaseUnits, setReleaseUnits] = useState('');

  useEffect(() => {
    loadItems();
    loadCategories();
  }, []);

  const loadItems = async () => {
    try {
      const data = await itemService.getAll();
      setItems(data);
    } catch (error) {
      setError('Failed to load items');
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const data = await categoryService.getAll();
      setCategories(data);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };

  const visibleItems = items.filter((item) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      String(item.barcode || '').toLowerCase().includes(query) ||
      String(item.category || '').toLowerCase().includes(query);

    const matchesCategory =
      categoryFilter === 'all' ||
      String(item.category_id || item.category || '').toLowerCase() === categoryFilter.toLowerCase();

    return matchesSearch && matchesCategory;
  });

  const {
    page,
    setPage,
    pageItems,
    total,
    totalPages,
    pageSize,
  } = usePagination(visibleItems, { resetKey: `${searchQuery}|${categoryFilter}` });

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    if (name === 'categoryId') {
      const selectedCategory = categories.find((cat) => String(cat.id) === String(value));
      setFormData({
        ...formData,
        categoryId: value,
        category: selectedCategory ? selectedCategory.name : '',
      });
    } else {
      setFormData({
        ...formData,
        [name]: value,
      });
    }
  };

  const handleCategoryCreated = async (created) => {
    const updated = await categoryService.getAll();
    setCategories(updated);
    setFormData((prev) => ({
      ...prev,
      categoryId: String(created.id),
      category: created.name,
    }));
    setShowCategoryModal(false);
  };

  const resetImageState = () => {
    setImagePreview(null);
    setRemoveImage(false);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      description: '',
      buyingPrice: '',
      sellingPrice: '',
      quantity: '',
      returnQuantity: '0',
      category: '',
      categoryId: '',
      image: null,
    });
    resetImageState();
    setShowCategoryModal(false);
    setShowModal(true);
    setError('');
    setSuccess('');
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      description: item.description,
      buyingPrice: item.buying_price || '',
      sellingPrice: item.selling_price || '',
      quantity: item.quantity,
      returnQuantity: item.return_quantity ?? 0,
      category: item.category,
      categoryId: item.category_id || '',
      image: null,
    });
    setImagePreview(resolveProductImageUrl(item.image_path) || null);
    setRemoveImage(false);
    setReleaseUnits('');
    setShowCategoryModal(false);
    setShowModal(true);
    setError('');
    setSuccess('');
  };

  const handleImageSelect = (imageData, imageError) => {
    if (imageError) {
      setError(imageError);
      return;
    }
    setFormData((prev) => ({ ...prev, image: imageData }));
    setImagePreview(imageData);
    setRemoveImage(false);
    setError('');
  };

  const handleImageRemove = () => {
    setFormData((prev) => ({ ...prev, image: null }));
    setImagePreview(null);
    setRemoveImage(true);
  };

  const buildPayload = () => {
    const payload = {
      name: formData.name.trim(),
      description: formData.description?.trim() || '',
      buyingPrice: formData.buyingPrice === '' ? 0 : Number(formData.buyingPrice),
      sellingPrice: Number(formData.sellingPrice),
      quantity: parseInt(formData.quantity, 10),
      category: formData.category || '',
      categoryId: formData.categoryId || null,
    };
    if (formData.image) {
      payload.image = formData.image;
    } else if (removeImage) {
      payload.removeImage = true;
    }
    return payload;
  };

  const formatSaveError = (err) => {
    const data = err.response?.data;
    if (!data) return 'Failed to save item';
    const detail = data.details?.map((d) => d.msg).join(', ');
    return detail ? `${data.error}: ${detail}` : data.error || 'Failed to save item';
  };

  const handleReleaseReturns = async () => {
    const units = parseInt(releaseUnits, 10);
    if (!editingItem || !Number.isInteger(units) || units < 1) {
      setError(t('releaseUnitsInvalid'));
      return;
    }
    setError('');
    try {
      const updated = await itemService.releaseReturns(editingItem.id, units);
      setEditingItem(updated);
      // Keep the open form on the new counts so saving it does not write the old floor back.
      setFormData((prev) => ({
        ...prev,
        quantity: updated.quantity,
        returnQuantity: updated.return_quantity ?? 0,
      }));
      setReleaseUnits('');
      setSuccess(t('releaseUnitsDone'));
      loadItems();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.error || t('releaseUnitsFailed'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const payload = buildPayload();
      if (editingItem) {
        await itemService.update(editingItem.id, payload);
        setSuccess('Item updated successfully');
      } else {
        await itemService.create(payload);
        setSuccess('Item added successfully');
      }
      setShowModal(false);
      loadItems();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(formatSaveError(err));
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: t('deleteItem'),
      message: t('deleteItemConfirm'),
      confirmLabel: t('delete'),
      cancelLabel: t('cancel'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await itemService.delete(id);
      setSuccess('Item deleted successfully');
      loadItems();
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      setError('Failed to delete item');
    }
  };

  if (loading) {
    return (
      <div className="d-flex align-items-center justify-content-center min-vh-100">
        <div className="text-center">
          <div className="spinner-border text-primary" aria-hidden="true">
            <span className="visually-hidden">{t('loading')}</span>
          </div>
          <p className="text-muted mt-2">{t('loadingInventory')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid matte-page admin-page inventory-page table-page">
      {/* Header */}
      <div className="row mb-3">
        <div className="col-12">
          <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between">
            <div className="d-flex align-items-center mb-3 mb-lg-0">
              <div>
                <h1 className="h3 mb-1">{t('inventoryManagement')}</h1>
                <p className="text-muted small mb-0">{t('inventorySubtitle')}</p>
              </div>
            </div>

            <div className="d-flex flex-column flex-sm-row gap-3">
              <div className="d-flex gap-2">
                <select
                  className="form-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{ minWidth: 150 }}
                >
                  <option value="all">{t('allCategories')}</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  className="form-control"
                  placeholder={t('searchNameOrBarcode')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ minWidth: 250 }}
                />
              </div>
              <ExportButton type="stock" dates="none" />
              {canManage && (
                <button onClick={openAddModal} className="btn btn-primary">
                  <i className="bi bi-plus-circle me-2"></i>{t('addProduct')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {success && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          <i className="bi bi-check-circle-fill me-2"></i>{success}
          <button type="button" className="btn-close" onClick={() => setSuccess('')}></button>
        </div>
      )}

      {error && (
        <div className="alert alert-danger alert-dismissible fade show" role="alert">
          <i className="bi bi-exclamation-triangle-fill me-2"></i>{error}
          <button type="button" className="btn-close" onClick={() => setError('')}></button>
        </div>
      )}

      {/* Inventory Table */}
      <div className="card table-panel">
        <div className="card-body p-0">
          {visibleItems.length === 0 ? (
            <div className="text-center py-5">
              <i className="bi bi-box-seam text-muted fs-1 mb-3"></i>
              <h5 className="text-muted">{t('noItemsFound')}</h5>
              <p className="text-muted">{t('tryAdjustSearch')}</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover admin-table mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="border-0 fw-semibold">{t('product')}</th>
                    <th className="border-0 fw-semibold">{t('category')}</th>
                    <th className="border-0 fw-semibold">{t('barcode')}</th>
                    <th className="border-0 fw-semibold">{t('sellingPrice')}</th>
                    <th className="border-0 fw-semibold">{t('stock')}</th>
                    <th className="border-0 fw-semibold">{t('Returns')}</th>
                    {canManage && <th className="border-0 fw-semibold">{t('actions')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <span className="product-thumbnail-wrap" style={{ width: 40, height: 40 }}>
                            <ProductThumbnail item={item} categories={categories} size={40} />
                          </span>
                          <div>
                            <div className="fw-semibold">{item.name}</div>
                            <small className="text-muted">{item.description || t('noDescription')}</small>
                          </div>
                        </div>
                      </td>
                      <td>{item.category_name || item.category || '-'}</td>
                      <td className="text-muted">{item.barcode || '-'}</td>
                      <td className="fw-semibold">
                        {formatMoney(item.selling_price ?? item.price ?? 0)}
                      </td>
                      <td>
                        {(() => {
                          const quantity = Number(item.quantity);
                          const threshold = Number(settings?.lowStockThreshold ?? 15);
                          if (quantity <= 0) return <span className="badge bg-danger">{quantity}</span>;
                          if (quantity <= threshold) return <span className="badge bg-warning text-dark">{quantity}</span>;
                          return <span className="badge bg-success">{quantity}</span>;
                        })()}
                      </td>
                      <td>
                        {Number(item.return_quantity) > 0 ? (
                          <span className="badge bg-secondary">{item.return_quantity}</span>
                        ) : (
                          <span className="text-muted">0</span>
                        )}
                      </td>
                      {canManage && (
                        <td>
                          <div className="btn-group">
                            <button
                              onClick={() => openEditModal(item)}
                              className="btn btn-outline-primary btn-sm"
                              aria-label={t('editProduct')}
                            >
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button
                              onClick={() => handleDelete(item.id)}
                              className="btn btn-outline-danger btn-sm"
                              aria-label={t('deleteItem')}
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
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
            label={t('products')}
          />
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg inventory-product-modal">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="bi bi-box-seam me-2"></i>
                  {editingItem ? t('editProduct') : t('addNewProduct')}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowModal(false)}
                ></button>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  {error && (
                    <div className="alert alert-danger">
                      <i className="bi bi-exclamation-triangle-fill me-2"></i>{error}
                    </div>
                  )}

                  <div className="row g-2">
                    <div className="col-md-6">
                      <label className="form-label fw-semibold">{t('productName')} *</label>
                      <input
                        type="text"
                        name="name"
                        className="form-control"
                        value={formData.name}
                        onChange={handleInputChange}
                        required
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold inventory-field-label">
                        {t('category')}
                        <button
                          type="button"
                          className="btn btn-link inventory-add-category-btn"
                          onClick={() => setShowCategoryModal(true)}
                          title={t('addCategory')}
                          aria-label={t('addCategory')}
                        >
                          <i className="bi bi-plus-circle"></i>
                        </button>
                      </label>
                      <select
                        name="categoryId"
                        className="form-select"
                        value={formData.categoryId}
                        onChange={handleInputChange}
                      >
                        <option value="">{t('selectCategory')}</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>

                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold">{t('description')}</label>
                      <input
                        type="text"
                        name="description"
                        className="form-control"
                        value={formData.description}
                        onChange={handleInputChange}
                        placeholder={t('optionalDescription')}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold">{t('buyingPrice')} *</label>
                      <div className="input-group">
                        <span className="input-group-text">{symbol}</span>
                        <input
                          type="number"
                          name="buyingPrice"
                          className="form-control"
                          value={formData.buyingPrice}
                          onChange={handleInputChange}
                          step="0.01"
                          min="0"
                          required
                        />
                      </div>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold">{t('sellingPrice')} *</label>
                      <div className="input-group">
                        <span className="input-group-text">{symbol}</span>
                        <input
                          type="number"
                          name="sellingPrice"
                          className="form-control"
                          value={formData.sellingPrice}
                          onChange={handleInputChange}
                          step="0.01"
                          min="0"
                          required
                        />
                      </div>
                    </div>

                    <div className={editingItem ? 'col-md-6' : 'col-12'}>
                      <label className="form-label fw-semibold">{t('stockQuantity')} *</label>
                      <input
                        type="number"
                        name="quantity"
                        className="form-control"
                        value={formData.quantity}
                        onChange={handleInputChange}
                        min="0"
                        required
                      />
                    </div>

                    {editingItem && (
                      <div className="col-md-6">
                        <label className="form-label fw-semibold">{t('Returns')}</label>
                        <input
                          type="number"
                          name="returnQuantity"
                          className="form-control"
                          value={formData.returnQuantity}
                          readOnly
                          min="0"
                        />
                        <small className="text-muted">
                          {t('returnStockHelp')}
                        </small>
                        <div className="input-group input-group-sm mt-2">
                          <input
                            type="number"
                            className="form-control"
                            aria-label={t('releaseUnits')}
                            placeholder={t('releaseUnits')}
                            value={releaseUnits}
                            onChange={(e) => setReleaseUnits(e.target.value)}
                            min="1"
                            max={Number(formData.returnQuantity) || undefined}
                            disabled={!(Number(formData.returnQuantity) > 0)}
                          />
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={handleReleaseReturns}
                            disabled={!(Number(formData.returnQuantity) > 0)}
                          >
                            {t('releaseToSellable')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="col-12">
                      <ProductImageField
                        imagePreview={imagePreview}
                        categoryId={formData.categoryId}
                        categories={categories}
                        onSelect={handleImageSelect}
                        onRemove={handleImageRemove}
                      />
                    </div>
                  </div>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowModal(false)}
                  >
                    {t('cancel')}
                  </button>
                  <button type="submit" className="btn btn-primary">
                    <i className="bi bi-check-circle me-2"></i>
                    {editingItem ? t('updateProduct') : t('addProduct')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <CategoryFormModal
        open={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        onCreated={handleCategoryCreated}
      />
    </div>
  );
};

export default Inventory;
