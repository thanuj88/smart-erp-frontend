import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import SellItems from './SellItems';

/** The till sells side items. Live check-in has its own page. */
function PosRegister() {
  const { t } = useTranslation();
  const { hasModule } = useAuth();
  if (hasModule('retailPos') || hasModule('inventory')) return <SellItems />;
  return (
    <div className="page-content">
      <h1 className="h4">{t('sidePos')}</h1>
      <p className="text-muted">{t('sidePosNeedsStock')}</p>
    </div>
  );
}

export default PosRegister;
