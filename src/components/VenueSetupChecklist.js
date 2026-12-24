import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { bookingService, packageService, resourceService } from '../services';
import { checklistState } from '../utils/venueChecklist';

const LINKS = {
  resources: '/resources',
  hours: '/resources',
  packages: '/packages',
  firstBooking: '/bookings',
};

function VenueSetupChecklist() {
  const { t } = useTranslation();
  const { user, term } = useAuth();
  const steps = user?.venueProfile?.checklist || [];
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!steps.length) return undefined;
    let cancelled = false;
    Promise.all([
      resourceService.list().catch(() => []),
      packageService.list().catch(() => []),
      bookingService.list().catch(() => []),
    ]).then(([resources, packages, bookings]) => {
      if (!cancelled) setState(checklistState(resources, packages, bookings));
    });
    return () => {
      cancelled = true;
    };
  }, [steps.length]);

  if (!steps.length || !state) return null;
  const done = steps.filter((step) => state[step]).length;
  if (done === steps.length) return null;

  return (
    <section className="card venue-setup mb-3" aria-label={t('setupTitle')}>
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h5 className="mb-0">{t('setupTitle')}</h5>
          <span className="text-muted small">{t('setupProgress', { done, total: steps.length })}</span>
        </div>
        <div className="progress venue-setup-bar mb-3" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length}>
          <div className="progress-bar" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <ol className="venue-setup-steps">
          {steps.map((step) => (
            <li key={step} className={state[step] ? 'is-done' : ''}>
              <i className={`bi ${state[step] ? 'bi-check-circle-fill' : 'bi-circle'}`} aria-hidden="true" />
              <div className="venue-setup-text">
                <strong>{t(`setupStep_${step}`, { resources: term('resources').toLowerCase() })}</strong>
                <span>{t(`setupStep_${step}Help`)}</span>
              </div>
              {!state[step] && LINKS[step] && (
                <Link to={LINKS[step]} className="btn btn-sm btn-outline-primary">{t('setupOpen')}</Link>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default VenueSetupChecklist;
