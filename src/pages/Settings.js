import React, { useEffect, useMemo, useRef, useState } from 'react';
import PageHeader from '../components/PageHeader';
import AdminAlerts from '../components/AdminAlerts';
import ReceiptPreview from '../components/ReceiptPreview';
import ReceiptPreviewFullscreen from '../components/ReceiptPreviewFullscreen';
import ReceiptLogoCropper from '../components/ReceiptLogoCropper';
import { settingsService } from '../services';
import { useAuth } from '../contexts/AuthContext';
import { useTenantSettings } from '../contexts/TenantSettingsContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { CURRENCY_OPTIONS } from '../utils/currency';
import { COUNTRIES, DEFAULT_COUNTRY_CODE } from '../utils/phone';
import { DEFAULT_RECEIPT, mergeReceipt, RECEIPT_PAPER_SIZES, getReceiptPaperSize } from '../utils/receipt';
import { resolveProductImageUrl } from '../utils/productImage';
import { RECEIPT_LOGO, RECEIPT_LOGO_HINT, validateReceiptLogoFile } from '../utils/receiptLogo';
import { useTranslation } from 'react-i18next';
import { DISCOUNT_ROLE_FIELDS, emptyDiscountLimitForm, MAX_DISCOUNT_PERCENT } from '../utils/discountLimit';

const TABS = [
  { id: 'store', labelKey: 'tabStoreDetails' },
  { id: 'currency', labelKey: 'tabCurrencyTax' },
  { id: 'discounts', labelKey: 'tabDiscounts' },
  { id: 'receipt', labelKey: 'tabReceipt' },
];

const Settings = () => {
  const { t } = useTranslation();
  const { refreshUser, hasModule, hasFeature, user } = useAuth();
  const { settings, reloadSettings, setSettings } = useTenantSettings();
  const { confirm } = useConfirm();
  const logoInputRef = useRef(null);
  const [activeTab, setActiveTab] = useState('store');
  const [formData, setFormData] = useState({
    businessName: '',
    currency: CURRENCY_OPTIONS[0].label,
    countryCode: DEFAULT_COUNTRY_CODE,
    taxRate: '0',
    taxMode: 'none',
    lowStockThreshold: '15',
    discountLimits: emptyDiscountLimitForm(),
    refundWindowDays: '30',
    cashRefundApprovalThreshold: '0',
    cancelGraceMinutes: '10',
    receipt: { ...DEFAULT_RECEIPT },
  });
  const [removeReceiptLogo, setRemoveReceiptLogo] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [cropSrc, setCropSrc] = useState(null);
  const [receiptFullscreen, setReceiptFullscreen] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState('');
  const [resetting, setResetting] = useState(false);

  const selectedCurrency = useMemo(
    () => CURRENCY_OPTIONS.find((c) => c.label === formData.currency) || CURRENCY_OPTIONS[0],
    [formData.currency]
  );

  const logoPreview = useMemo(() => {
    if (removeReceiptLogo) return null;
    return resolveProductImageUrl(formData.receipt.logo);
  }, [formData.receipt.logo, removeReceiptLogo]);

  const receiptPreviewProps = {
    businessName: formData.businessName,
    currency: selectedCurrency,
    taxRate: formData.taxRate,
    taxMode: formData.taxMode,
    receipt: {
      ...formData.receipt,
      logo: removeReceiptLogo ? null : formData.receipt.logo,
    },
  };

  useEffect(() => {
    if (!settings) return;
    setFormData({
      businessName: settings.businessName || '',
      currency: settings.currencyLabel || CURRENCY_OPTIONS[0].label,
      countryCode: settings.countryCode || DEFAULT_COUNTRY_CODE,
      taxRate: String(settings.taxRate ?? 0),
      taxMode: settings.taxMode || 'none',
      lowStockThreshold: String(settings.lowStockThreshold ?? 15),
      discountLimits: {
        ...emptyDiscountLimitForm(),
        ...Object.fromEntries(
          DISCOUNT_ROLE_FIELDS.map(([role]) => [
            role,
            String(settings.discountLimits?.[role] ?? emptyDiscountLimitForm()[role]),
          ])
        ),
      },
      refundWindowDays: String(settings.refundWindowDays ?? 30),
      cashRefundApprovalThreshold: String(settings.cashRefundApprovalThreshold ?? 0),
      cancelGraceMinutes: String(settings.cancelGraceMinutes ?? 10),
      receipt: mergeReceipt(settings.receipt, settings.receiptFooter),
    });
    setRemoveReceiptLogo(false);
    setLogoError('');
  }, [settings]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleReceiptChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      receipt: {
        ...prev.receipt,
        [name]: type === 'checkbox' ? checked : value,
      },
    }));
  };

  const handleLogoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError('');
    setError('');
    try {
      const dataUrl = await validateReceiptLogoFile(file, logoInputRef.current);
      if (logoInputRef.current) logoInputRef.current.value = '';
      setCropSrc(dataUrl);
    } catch (err) {
      setLogoError(err.message || 'Invalid logo file.');
    }
  };

  const handleLogoCropApply = (dataUrl) => {
    setCropSrc(null);
    setRemoveReceiptLogo(false);
    setLogoError('');
    setFormData((prev) => ({
      ...prev,
      receipt: { ...prev.receipt, logo: dataUrl },
    }));
  };

  const handleLogoCropCancel = () => {
    setCropSrc(null);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleLogoAdjust = () => {
    if (!logoPreview) return;
    setLogoError('');
    setCropSrc(logoPreview);
  };

  const handleLogoRemove = () => {
    if (logoInputRef.current) logoInputRef.current.value = '';
    setLogoError('');
    setRemoveReceiptLogo(true);
    setFormData((prev) => ({
      ...prev,
      receipt: { ...prev.receipt, logo: null },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const receiptPayload = { ...formData.receipt };
      if (removeReceiptLogo) {
        receiptPayload.logo = null;
      } else if (receiptPayload.logo && !String(receiptPayload.logo).startsWith('data:')) {
        delete receiptPayload.logo;
      }

      const updated = await settingsService.update({
        businessName: formData.businessName,
        currency: formData.currency,
        currencySymbol: selectedCurrency.symbol,
        countryCode: formData.countryCode,
        taxRate: parseFloat(formData.taxRate) || 0,
        taxMode: formData.taxMode || 'none',
        lowStockThreshold: parseInt(formData.lowStockThreshold, 10) || 0,
        discountLimits: Object.fromEntries(
          DISCOUNT_ROLE_FIELDS.map(([role]) => {
            const n = parseFloat(formData.discountLimits?.[role]);
            const value = Number.isFinite(n) ? Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, n)) : 0;
            return [role, value];
          })
        ),
        refundWindowDays: Math.min(3650, Math.max(0, parseInt(formData.refundWindowDays, 10) || 0)),
        cashRefundApprovalThreshold: Math.max(0, parseFloat(formData.cashRefundApprovalThreshold) || 0),
        cancelGraceMinutes: Math.min(1440, Math.max(0, parseInt(formData.cancelGraceMinutes, 10) || 0)),
        receiptFooter: formData.receipt.footer,
        receipt: receiptPayload,
        removeReceiptLogo,
      });
      setSettings(updated);
      await reloadSettings();
      await refreshUser();
      setSuccess('Settings saved. Currency updates apply for all staff in this store.');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleResetBusinessData = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const confirmed = await confirm({
      title: t('resetBusinessDataConfirmTitle'),
      message: t('resetBusinessDataConfirmMessage'),
      confirmLabel: t('resetBusinessDataConfirmButton'),
      cancelLabel: t('cancel'),
      variant: 'danger',
    });
    if (!confirmed) return;

    setResetting(true);
    try {
      const result = await settingsService.resetBusinessData();
      setResetConfirmation('');
      setSuccess(t('resetBusinessDataSuccess', { count: result.deletedCount }));
    } catch (err) {
      setError(err.response?.data?.error || t('resetBusinessDataError'));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="container-fluid matte-page admin-page settings-page">
      <PageHeader
        title={t('storeSettings')}
        subtitle={t('settingsSubtitle')}
        actions={
          <button type="submit" form="store-settings-form" className="btn btn-primary" disabled={saving}>
            {saving ? t('saving') : t('saveSettings')}
          </button>
        }
      />

      <AdminAlerts success={success} error={error} onClearSuccess={() => setSuccess('')} onClearError={() => setError('')} />

      <form
        id="store-settings-form"
        onSubmit={handleSubmit}
        className={`settings-form${activeTab === 'receipt' ? ' is-receipt' : ''}`}
      >
        <div className={`card settings-card${activeTab === 'receipt' ? ' settings-card--receipt' : ''}`}>
          <div className="card-header settings-card-tabs">
            <ul className="nav nav-tabs admin-tabs mb-0">
              {TABS.map((tab) => (
                <li className="nav-item" key={tab.id}>
                  <button
                    type="button"
                    className={`nav-link ${activeTab === tab.id ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {t(tab.labelKey)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="card-body">
            {activeTab === 'store' && (
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="settings-business-name" className="form-label fw-semibold">
                    {t('businessName')}
                  </label>
                  <input
                    id="settings-business-name"
                    type="text"
                    name="businessName"
                    className="form-control"
                    value={formData.businessName}
                    onChange={handleChange}
                  />
                </div>
                {user?.businessType === 'booking' && (
                  <div className="col-12">
                    <label className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={hasModule('inventory')}
                        onChange={async (event) => {
                          setError('');
                          try {
                            await settingsService.updateModules(event.target.checked ? ['inventory'] : []);
                            await refreshUser();
                            setSuccess(event.target.checked ? t('stockItemsOn') : t('stockItemsOff'));
                          } catch (err) {
                            setError(err.response?.data?.error || t('settingsSaveFailed'));
                          }
                        }}
                      />
                      <span className="form-check-label">{t('sellStockItems')}</span>
                    </label>
                    <div className="form-text">{t('sellStockItemsHelp')}</div>
                  </div>
                )}
                <div className="col-md-6">
                  <label htmlFor="settings-country" className="form-label fw-semibold">
                    {t('country')}
                  </label>
                  <select
                    id="settings-country"
                    name="countryCode"
                    className="form-select"
                    value={formData.countryCode}
                    onChange={handleChange}
                  >
                    {COUNTRIES.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.flag} {country.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label htmlFor="settings-low-stock" className="form-label fw-semibold">
                    {t('lowStockThreshold')}
                  </label>
                  <input
                    id="settings-low-stock"
                    type="number"
                    name="lowStockThreshold"
                    className="form-control"
                    value={formData.lowStockThreshold}
                    onChange={handleChange}
                    min="0"
                  />
                </div>
                {user?.businessType === 'booking' && (
                  <div className="col-md-6">
                    <label htmlFor="settings-cancel-grace" className="form-label fw-semibold">
                      {t('cancelGraceMinutes')}
                    </label>
                    <input
                      id="settings-cancel-grace"
                      type="number"
                      name="cancelGraceMinutes"
                      className="form-control"
                      value={formData.cancelGraceMinutes}
                      onChange={handleChange}
                      min="0"
                      max="1440"
                      step="1"
                    />
                    <div className="form-text">{t('cancelGraceMinutesHelp')}</div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'currency' && (
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="settings-currency" className="form-label fw-semibold">
                    {t('currency')}
                  </label>
                  <div className="settings-currency-field">
                    <span className="settings-currency-prefix" aria-label={t('currency')}>
                      {selectedCurrency.symbol}
                    </span>
                    <select
                      id="settings-currency"
                      name="currency"
                      className="form-select"
                      value={formData.currency}
                      onChange={handleChange}
                      aria-label={t('currency')}
                    >
                      {CURRENCY_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.label}>
                          {opt.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="col-md-6">
                  <label htmlFor="settings-tax-mode" className="form-label fw-semibold">
                    {t('taxMode')}
                  </label>
                  <select
                    id="settings-tax-mode"
                    name="taxMode"
                    className="form-select"
                    value={formData.taxMode}
                    onChange={handleChange}
                  >
                    <option value="none">{t('taxModeNone')}</option>
                    <option value="inclusive">{t('taxModeInclusive')}</option>
                    <option value="exclusive">{t('taxModeExclusive')}</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label htmlFor="settings-tax-rate" className="form-label fw-semibold">
                    {t('taxRatePercent')}
                  </label>
                  <input
                    id="settings-tax-rate"
                    type="number"
                    name="taxRate"
                    className="form-control"
                    value={formData.taxRate}
                    onChange={handleChange}
                    min="0"
                    step="0.01"
                  />
                </div>
              </div>
            )}

            {activeTab === 'discounts' && (
              <div className="row g-3">
                <div className="col-12">
                  <p className="text-muted small mb-0">{t('discountLimitsHelp')}</p>
                </div>
                {DISCOUNT_ROLE_FIELDS.map(([role, label]) => (
                  <div className="col-md-4" key={role}>
                    <label htmlFor={`discount-limit-${role}`} className="form-label fw-semibold">
                      {label}
                    </label>
                    <input
                      id={`discount-limit-${role}`}
                      type="number"
                      className="form-control"
                      min="0"
                      max={MAX_DISCOUNT_PERCENT}
                      step="0.01"
                      value={formData.discountLimits?.[role] ?? ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          discountLimits: { ...prev.discountLimits, [role]: e.target.value },
                        }))
                      }
                    />
                  </div>
                ))}
                <div className="col-12 mt-2">
                  <h2 className="h6 mb-1">{t('refundControls')}</h2>
                  <p className="text-muted small mb-0">{t('refundControlsHelp')}</p>
                </div>
                <div className="col-md-4">
                  <label htmlFor="refund-window-days" className="form-label fw-semibold">
                    {t('refundWindowDays')}
                  </label>
                  <input
                    id="refund-window-days"
                    type="number"
                    className="form-control"
                    min="0"
                    max="3650"
                    step="1"
                    value={formData.refundWindowDays}
                    onChange={(e) => setFormData((prev) => ({ ...prev, refundWindowDays: e.target.value }))}
                  />
                </div>
                <div className="col-md-4">
                  {hasFeature('approvals') && (
                  <>
                  <label htmlFor="cash-refund-threshold" className="form-label fw-semibold">
                    {t('cashRefundApproval')}
                  </label>
                  <input
                    id="cash-refund-threshold"
                    type="number"
                    className="form-control"
                    min="0"
                    step="0.01"
                    value={formData.cashRefundApprovalThreshold}
                    onChange={(e) => setFormData((prev) => ({ ...prev, cashRefundApprovalThreshold: e.target.value }))}
                  />
                  </>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'receipt' && (
              <div className="receipt-designer">
                <div className="receipt-designer-form">
                  <input
                    ref={logoInputRef}
                    type="file"
                    className="d-none"
                    accept={RECEIPT_LOGO.accept}
                    onChange={handleLogoSelect}
                  />

                  <div className="receipt-field">
                    <label className="form-label fw-semibold">{t('logo')}</label>
                    {logoPreview ? (
                      <div className="receipt-logo-row">
                        <button
                          type="button"
                          className="receipt-logo-btn"
                          onClick={handleLogoAdjust}
                          title={t('adjustLogo')}
                        >
                          <img src={logoPreview} alt="Receipt logo" />
                        </button>
                        <div className="d-flex gap-2 flex-wrap">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={handleLogoAdjust}
                          >
                            {t('adjust')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => logoInputRef.current?.click()}
                          >
                            {t('change')}
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-danger" onClick={handleLogoRemove}>
                            {t('remove')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="receipt-logo-empty"
                        onClick={() => logoInputRef.current?.click()}
                      >
                        {t('uploadLogo')}
                      </button>
                    )}
                    {logoError ? (
                      <div className="invalid-feedback d-block">{logoError}</div>
                    ) : (
                      <div className="form-text mb-0">{RECEIPT_LOGO_HINT}</div>
                    )}
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-paper-size" className="form-label fw-semibold">
                      {t('printerPaperSize')}
                    </label>
                    <select
                      id="receipt-paper-size"
                      name="paperSize"
                      className="form-select form-select-sm"
                      value={formData.receipt.paperSize}
                      onChange={handleReceiptChange}
                    >
                      {RECEIPT_PAPER_SIZES.map((size) => (
                        <option key={size.code} value={size.code}>
                          {size.label}
                        </option>
                      ))}
                    </select>
                    <div className="form-text mb-0">
                      {getReceiptPaperSize(formData.receipt.paperSize).hint}
                    </div>
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-slogan" className="form-label fw-semibold">
                      {t('slogan')}
                    </label>
                    <input
                      id="receipt-slogan"
                      name="slogan"
                      className="form-control form-control-sm"
                      value={formData.receipt.slogan}
                      onChange={handleReceiptChange}
                      placeholder="We're here to help."
                    />
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-registration" className="form-label fw-semibold">
                      {t('registrationAbn')}
                    </label>
                    <input
                      id="receipt-registration"
                      name="registrationNumber"
                      className="form-control form-control-sm"
                      value={formData.receipt.registrationNumber}
                      onChange={handleReceiptChange}
                      placeholder="ABN 123456789"
                    />
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-address" className="form-label fw-semibold">
                      {t('address')}
                    </label>
                    <input
                      id="receipt-address"
                      name="address"
                      className="form-control form-control-sm"
                      value={formData.receipt.address}
                      onChange={handleReceiptChange}
                      placeholder="Street, city, postcode"
                    />
                  </div>

                  <div className="row g-2">
                    <div className="col-md-6">
                      <label htmlFor="receipt-email" className="form-label fw-semibold">
                        {t('email')}
                      </label>
                      <input
                        id="receipt-email"
                        name="email"
                        className="form-control form-control-sm"
                        value={formData.receipt.email}
                        onChange={handleReceiptChange}
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="receipt-website" className="form-label fw-semibold">
                        {t('website')}
                      </label>
                      <input
                        id="receipt-website"
                        name="website"
                        className="form-control form-control-sm"
                        value={formData.receipt.website}
                        onChange={handleReceiptChange}
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="receipt-phone" className="form-label fw-semibold">
                        {t('phone')}
                      </label>
                      <input
                        id="receipt-phone"
                        name="phone"
                        className="form-control form-control-sm"
                        value={formData.receipt.phone}
                        onChange={handleReceiptChange}
                      />
                    </div>
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-header-message" className="form-label fw-semibold">
                      {t('headerMessage')}
                    </label>
                    <input
                      id="receipt-header-message"
                      name="headerMessage"
                      className="form-control form-control-sm"
                      value={formData.receipt.headerMessage}
                      onChange={handleReceiptChange}
                      placeholder="We proudly support local suppliers."
                    />
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-invoice-title" className="form-label fw-semibold">
                      {t('invoiceTitle')}
                    </label>
                    <input
                      id="receipt-invoice-title"
                      name="invoiceTitle"
                      className="form-control form-control-sm"
                      value={formData.receipt.invoiceTitle}
                      onChange={handleReceiptChange}
                    />
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-return-policy" className="form-label fw-semibold">
                      {t('returnPolicy')}
                    </label>
                    <textarea
                      id="receipt-return-policy"
                      name="returnPolicy"
                      className="form-control form-control-sm"
                      rows={2}
                      value={formData.receipt.returnPolicy}
                      onChange={handleReceiptChange}
                    />
                  </div>

                  <div className="receipt-field">
                    <label htmlFor="receipt-footer" className="form-label fw-semibold">
                      {t('thankYouMessage')}
                    </label>
                    <input
                      id="receipt-footer"
                      name="footer"
                      className="form-control form-control-sm"
                      value={formData.receipt.footer}
                      onChange={handleReceiptChange}
                    />
                  </div>

                  <div className="form-check">
                    <input
                      id="receipt-show-qr"
                      name="showQrCode"
                      className="form-check-input"
                      type="checkbox"
                      checked={Boolean(formData.receipt.showQrCode)}
                      onChange={handleReceiptChange}
                    />
                    <label htmlFor="receipt-show-qr" className="form-check-label">
                      {t('showSaleQr')}
                    </label>
                  </div>

                  <div className="form-check">
                    <input
                      id="receipt-show-voucher"
                      name="showVoucher"
                      className="form-check-input"
                      type="checkbox"
                      checked={Boolean(formData.receipt.showVoucher)}
                      onChange={handleReceiptChange}
                    />
                    <label htmlFor="receipt-show-voucher" className="form-check-label">
                      {t('includeGiftVoucher')}
                    </label>
                  </div>

                  {formData.receipt.showVoucher && (
                    <>
                      <div className="receipt-field">
                        <label htmlFor="receipt-voucher-title" className="form-label fw-semibold">
                          {t('voucherTitle')}
                        </label>
                        <input
                          id="receipt-voucher-title"
                          name="voucherTitle"
                          className="form-control form-control-sm"
                          value={formData.receipt.voucherTitle}
                          onChange={handleReceiptChange}
                        />
                      </div>
                      <div className="row g-2">
                        <div className="col-6">
                          <label htmlFor="receipt-voucher-offer-type" className="form-label fw-semibold">
                            {t('offerType')}
                          </label>
                          <select
                            id="receipt-voucher-offer-type"
                            name="voucherOfferType"
                            className="form-select form-select-sm"
                            value={formData.receipt.voucherOfferType || 'percent'}
                            onChange={handleReceiptChange}
                          >
                            <option value="percent">{t('percentage')}</option>
                            <option value="value">{t('fixedValue')}</option>
                          </select>
                        </div>
                        <div className="col-6">
                          <label htmlFor="receipt-voucher-offer-value" className="form-label fw-semibold">
                            {t('offerValue')}
                          </label>
                          {formData.receipt.voucherOfferType === 'value' ? (
                            <div className="settings-currency-field">
                              <span className="settings-currency-prefix" aria-hidden="true">
                                {selectedCurrency.symbol}
                              </span>
                              <input
                                id="receipt-voucher-offer-value"
                                name="voucherOfferValue"
                                type="number"
                                min="0"
                                step="0.01"
                                className="form-control form-control-sm"
                                value={formData.receipt.voucherOfferValue}
                                onChange={handleReceiptChange}
                              />
                            </div>
                          ) : (
                            <div className="input-group input-group-sm">
                              <input
                                id="receipt-voucher-offer-value"
                                name="voucherOfferValue"
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                className="form-control"
                                value={formData.receipt.voucherOfferValue}
                                onChange={handleReceiptChange}
                              />
                              <span className="input-group-text">%</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="receipt-field">
                        <label htmlFor="receipt-voucher-offer" className="form-label fw-semibold">
                          {t('offerText')}
                        </label>
                        <input
                          id="receipt-voucher-offer"
                          name="voucherOfferText"
                          className="form-control form-control-sm"
                          value={formData.receipt.voucherOfferText}
                          onChange={handleReceiptChange}
                        />
                      </div>
                      <div className="receipt-field">
                        <label htmlFor="receipt-voucher-loyalty" className="form-label fw-semibold">
                          {t('loyaltyMessage')}
                        </label>
                        <textarea
                          id="receipt-voucher-loyalty"
                          name="voucherLoyaltyText"
                          className="form-control form-control-sm"
                          rows={2}
                          value={formData.receipt.voucherLoyaltyText}
                          onChange={handleReceiptChange}
                        />
                      </div>
                      <div className="receipt-field">
                        <label htmlFor="receipt-voucher-terms" className="form-label fw-semibold">
                          {t('terms')}
                        </label>
                        <textarea
                          id="receipt-voucher-terms"
                          name="voucherTerms"
                          className="form-control form-control-sm"
                          rows={2}
                          value={formData.receipt.voucherTerms}
                          onChange={handleReceiptChange}
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="receipt-designer-preview">
                  <div className="receipt-designer-preview-label">
                    <span>{t('livePreview')} · {getReceiptPaperSize(formData.receipt.paperSize).code}</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => setReceiptFullscreen(true)}
                    >
                      <i className="bi bi-arrows-fullscreen me-1"></i>
                      {t('fullScreen')}
                    </button>
                  </div>
                  <div className="receipt-preview-stage">
                    <ReceiptPreview {...receiptPreviewProps} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </form>
      {['TENANT_ADMIN', 'admin'].includes(user?.role) && (
        <section className="card border-danger mt-4" aria-labelledby="reset-business-data-title">
          <div className="card-body">
            <h2 id="reset-business-data-title" className="h5 text-danger">
              {t('resetBusinessDataTitle')}
            </h2>
            <p className="mb-3">{t('resetBusinessDataDescription')}</p>
            <form onSubmit={handleResetBusinessData}>
              <label htmlFor="reset-business-data-confirmation" className="form-label fw-semibold">
                {t('resetBusinessDataTypedLabel')}
              </label>
              <div className="d-flex flex-wrap gap-2">
                <input
                  id="reset-business-data-confirmation"
                  className="form-control"
                  style={{ maxWidth: '16rem' }}
                  autoComplete="off"
                  value={resetConfirmation}
                  onChange={(event) => setResetConfirmation(event.target.value)}
                  aria-label={t('resetBusinessDataTypedLabel')}
                />
                <button
                  type="submit"
                  className="btn btn-danger"
                  disabled={resetConfirmation !== 'RESET' || resetting}
                >
                  {resetting ? t('resetBusinessDataWorking') : t('resetBusinessDataButton')}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}
      {receiptFullscreen ? (
        <ReceiptPreviewFullscreen {...receiptPreviewProps} onClose={() => setReceiptFullscreen(false)} />
      ) : null}
      {cropSrc ? (
        <ReceiptLogoCropper
          src={cropSrc}
          onApply={handleLogoCropApply}
          onCancel={handleLogoCropCancel}
          onError={(message) => {
            setCropSrc(null);
            setLogoError(message);
          }}
        />
      ) : null}
    </div>
  );
};

export default Settings;
