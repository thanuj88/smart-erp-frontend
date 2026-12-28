import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { exportService } from '../services';
import { useAuth } from '../contexts/AuthContext';
import {
  EXPORT_FEATURE,
  EXPORT_PERMISSIONS,
  defaultRange,
  exportFilename,
  rangeProblem,
  saveBlob,
} from '../utils/exports';

/**
 * "Export Excel/CSV" for one dataset. Renders nothing when the plan or the role does not allow it.
 * `dates`: 'required' asks for a range, 'optional' allows leaving it empty, 'none' downloads at once.
 * `from` / `to` prefill the dialog from the page's own date filter.
 */
const ExportButton = ({ type, dates = 'required', from = '', to = '' }) => {
  const { t } = useTranslation();
  const { hasPlanFeature, hasPermission } = useAuth();
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState({ from: '', to: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!hasPlanFeature(EXPORT_FEATURE) || !hasPermission(EXPORT_PERMISSIONS[type])) return null;

  const download = async (chosen) => {
    setBusy(true);
    setError('');
    try {
      const blob = await exportService.download(type, chosen);
      saveBlob(blob, exportFilename(type, chosen.from, chosen.to));
      setOpen(false);
    } catch (err) {
      setError(err.response?.data?.error || t('exportFailed'));
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    setError('');
    if (dates === 'none') {
      download({});
      return;
    }
    setRange(dates === 'optional' ? { from, to } : defaultRange(from, to));
    setOpen(true);
  };

  const submit = (event) => {
    event.preventDefault();
    const problem = rangeProblem(range.from, range.to, { optional: dates === 'optional' });
    if (problem) {
      setError(t(problem));
      return;
    }
    download(range);
  };

  return (
    <>
      <button type="button" className="btn btn-outline-secondary text-nowrap" onClick={start} disabled={busy}>
        <i className="bi bi-download me-2"></i>
        {busy ? t('exportPreparing') : t('exportCsv')}
      </button>
      {error && !open ? <span className="text-danger small align-self-center" role="alert">{error}</span> : null}

      {open && (
        <div className="modal show d-block text-start" tabIndex="-1" role="dialog" style={{ background: 'rgba(0,0,0,0.4)' }}>
          <div className="modal-dialog">
            <form className="modal-content" onSubmit={submit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title">{t('exportCsv')}</h5>
                <button type="button" className="btn-close" onClick={() => setOpen(false)} aria-label={t('Cancel')}></button>
              </div>
              <div className="modal-body">
                <p className="text-muted small">{t(dates === 'optional' ? 'exportOptionalDates' : 'exportDatesOnly')}</p>
                {error ? <div className="alert alert-danger py-2" role="alert">{error}</div> : null}
                <div className="row g-2">
                  <div className="col-sm-6">
                    <label className="form-label" htmlFor={`export-from-${type}`}>{t('exportFrom')}</label>
                    <input
                      id={`export-from-${type}`}
                      type="date"
                      className="form-control"
                      value={range.from}
                      onChange={(e) => setRange({ ...range, from: e.target.value })}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label" htmlFor={`export-to-${type}`}>{t('exportTo')}</label>
                    <input
                      id={`export-to-${type}`}
                      type="date"
                      className="form-control"
                      value={range.to}
                      onChange={(e) => setRange({ ...range, to: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setOpen(false)}>
                  {t('Cancel')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? t('exportPreparing') : t('exportDownload')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

ExportButton.propTypes = {
  type: PropTypes.oneOf(Object.keys(EXPORT_PERMISSIONS)).isRequired,
  dates: PropTypes.oneOf(['required', 'optional', 'none']),
  from: PropTypes.string,
  to: PropTypes.string,
};

export default ExportButton;
