import React from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

function CustomerPhoneMatch({ status, customer, showNew }) {
  const { t } = useTranslation();
  if (status === 'loading') {
    return <div className="form-text">{t('lookingUpCustomer')}</div>;
  }
  if (status === 'matched' && customer) {
    return (
      <div className="alert alert-info py-2 mt-2 mb-0" role="status">
        {t('customerPhoneMatched', {
          name: customer.name || t('customer'),
          phone: customer.phone || '',
        })}
      </div>
    );
  }
  if (showNew && status === 'none') {
    return <div className="form-text">{t('customerPhoneNew')}</div>;
  }
  return null;
}

CustomerPhoneMatch.propTypes = {
  status: PropTypes.string,
  customer: PropTypes.shape({
    name: PropTypes.string,
    phone: PropTypes.string,
  }),
  showNew: PropTypes.bool,
};

export default CustomerPhoneMatch;
