import React from 'react';
import PropTypes from 'prop-types';
import { BUSINESS_FAMILIES, VENUE_TYPES } from '../config/venueTypes';

function CardGroup({ name, legend, options, value, onChange, compact }) {
  return (
    <fieldset className="biz-picker-group">
      <legend className="form-label fw-semibold">{legend}</legend>
      <div className={`biz-picker-grid${compact ? ' is-compact' : ''}`}>
        {options.map((option) => (
          <label key={option.key} className={`biz-card${value === option.key ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={name}
              value={option.key}
              checked={value === option.key}
              onChange={() => onChange(option.key)}
            />
            <i className={`bi ${option.icon} biz-card-icon`} aria-hidden="true" />
            <span className="biz-card-text">
              <span className="biz-card-title">{option.label}</span>
              <span className="biz-card-desc">{option.description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

CardGroup.propTypes = {
  name: PropTypes.string.isRequired,
  legend: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(PropTypes.object).isRequired,
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  compact: PropTypes.bool,
};

/** Business family first, then the kind of venue for booking shops. */
function BusinessTypePicker({ businessType, venueType, onChange, idPrefix = 'biz' }) {
  const bookingSelected = businessType === 'booking';
  return (
    <div className={`biz-picker${bookingSelected ? ' is-booking' : ''}`}>
      <CardGroup
        name={`${idPrefix}-family`}
        legend="Business type"
        options={BUSINESS_FAMILIES}
        value={businessType}
        onChange={(key) => onChange({ businessType: key, venueType: key === 'booking' ? venueType : '' })}
      />
      {bookingSelected && (
        <div className="biz-booking-drawer">
          <CardGroup
            name={`${idPrefix}-venue`}
            legend="What kind of venue?"
            options={VENUE_TYPES}
            value={venueType}
            compact
            onChange={(key) => onChange({ businessType, venueType: key })}
          />
        </div>
      )}
    </div>
  );
}

BusinessTypePicker.propTypes = {
  businessType: PropTypes.string.isRequired,
  venueType: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  idPrefix: PropTypes.string,
};

export default BusinessTypePicker;
