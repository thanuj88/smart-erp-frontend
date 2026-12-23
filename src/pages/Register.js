import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import BusinessTypePicker from '../components/BusinessTypePicker';
import Captcha, { RECAPTCHA_SITE_KEY } from '../components/Captcha';
import { APP_CONFIG } from '../config/app';
import { authService } from '../services';
import useAuthBodyClass from '../hooks/useAuthBodyClass';
import {
  COUNTRIES,
  DEFAULT_COUNTRY_CODE,
  getCountry,
  phoneValidationMessage,
  sanitizePhoneInput,
  toE164,
} from '../utils/phone';

const Register = () => {
  useAuthBodyClass('register');

  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    businessName: '',
    password: '',
    confirmPassword: '',
    country: DEFAULT_COUNTRY_CODE,
    phone: '',
    businessType: 'retail',
    venueType: '',
  });
  const [success, setSuccess] = useState('');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const selectedCountry = useMemo(() => getCountry(form.country), [form.country]);

  const updatePhoneError = (phone, country) => {
    setPhoneError(phoneValidationMessage(phone, country) || '');
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'country') {
      setForm((prev) => ({ ...prev, country: value }));
      if (phoneTouched || form.phone.trim()) {
        updatePhoneError(form.phone, value);
      }
      return;
    }
    if (name === 'phone') {
      const next = sanitizePhoneInput(value, getCountry(form.country));
      setForm((prev) => ({ ...prev, phone: next }));
      if (phoneTouched || next.trim()) {
        updatePhoneError(next, form.country);
      }
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setPhoneTouched(true);
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!form.businessName.trim()) {
      setError('Business name is required.');
      return;
    }
    if (form.businessType === 'booking' && !form.venueType) {
      setError('Choose the kind of venue.');
      return;
    }
    const nextPhoneError = phoneValidationMessage(form.phone, form.country);
    if (nextPhoneError) {
      setPhoneError(nextPhoneError);
      setError(nextPhoneError);
      return;
    }
    setLoading(true);
    try {
      const result = await authService.register({
        fullName: form.fullName,
        email: form.email,
        businessName: form.businessName,
        password: form.password,
        country: form.country,
        phone: toE164(form.phone, form.country),
        captchaToken,
        businessType: form.businessType,
        venueType: form.businessType === 'booking' ? form.venueType : undefined,
      });
      setSuccess(result.message);
      if (result.verifyUrl) {
        setVerifyUrl(result.verifyUrl);
      } else {
        setTimeout(() => navigate('/login', { state: { registered: true } }), 2000);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
      // A token works once. Make the person tick the box again.
      setCaptchaToken(null);
      setCaptchaResetKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = () => {
    setError('Google sign-up is not configured in this demo.');
  };

  const field = (id, label, required, children) => (
    <div className="auth-register-field">
      <label htmlFor={id} className="form-label auth-label">
        {label} {required && <span className="text-danger">*</span>}
      </label>
      {children}
    </div>
  );

  return (
    <AuthLayout variant="register">
      <div className="auth-register-intro">
        <h1 className="auth-title">Create Account</h1>
        <p className="auth-subtitle auth-register-subtitle">
          Join {APP_CONFIG.name} to manage inventory, sales, and your store in one place.
        </p>
      </div>

      {success && (
        <div className="alert alert-success auth-alert" role="alert">
          <i className="bi bi-check-circle me-2"></i>
          {success}
          {verifyUrl && (
            <div className="mt-2">
              <a href={verifyUrl}>Verify this email</a>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="alert alert-danger auth-alert" role="alert">
          <i className="bi bi-exclamation-circle me-2"></i>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form auth-register-form">
        {field(
          'businessName',
          'Business / store name',
          true,
          <input
            id="businessName"
            name="businessName"
            type="text"
            className="form-control auth-input"
            value={form.businessName}
            onChange={handleChange}
            required
          />
        )}
        <div className="mb-3">
          <BusinessTypePicker
            idPrefix="register"
            businessType={form.businessType}
            venueType={form.venueType}
            onChange={(next) => setForm((prev) => ({ ...prev, ...next }))}
          />
          {form.businessType === 'booking' && (
            <div className="form-text">
              We add a few sample resources and packages for your venue. You can rename or delete them, and add drinks and snacks later.
            </div>
          )}
        </div>
        {field(
          'fullName',
          'Full name',
          true,
          <input
            id="fullName"
            name="fullName"
            type="text"
            className="form-control auth-input"
            value={form.fullName}
            onChange={handleChange}
            required
          />
        )}
        {field(
          'email',
          'Email',
          true,
          <div className="auth-input-wrap">
            <input
              id="email"
              name="email"
              type="email"
              className="form-control auth-input"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
              required
            />
            <i className="bi bi-envelope auth-input-icon"></i>
          </div>
        )}
        <div className="auth-register-row">
          {field(
            'country',
            'Country',
            true,
            <select
              id="country"
              name="country"
              className="form-select auth-input"
              value={form.country}
              onChange={handleChange}
              required
            >
              {COUNTRIES.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.flag} {country.name} (+{country.dialCode})
                </option>
              ))}
            </select>
          )}
          {field(
            'phone',
            'Phone number',
            true,
            <>
              <div className={`auth-phone-input${phoneError ? ' is-invalid' : ''}`}>
                <span className="auth-phone-prefix">+{selectedCountry.dialCode}</span>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  className={`form-control auth-input${phoneError ? ' is-invalid' : ''}`}
                  value={form.phone}
                  onChange={handleChange}
                  onBlur={() => {
                    setPhoneTouched(true);
                    updatePhoneError(form.phone, form.country);
                  }}
                  placeholder={selectedCountry.example}
                  required
                />
              </div>
              {phoneError ? (
                <div className="invalid-feedback d-block">{phoneError}</div>
              ) : (
                <div className="form-text">Use a {selectedCountry.name} number, e.g. {selectedCountry.example}</div>
              )}
            </>
          )}
        </div>
        <div className="auth-register-row">
          {field(
            'password',
            'Password',
            true,
            <div className="auth-input-wrap">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="form-control auth-input"
                value={form.password}
                onChange={handleChange}
                minLength={8}
                required
              />
              <button
                type="button"
                className="auth-input-icon-btn"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
              </button>
            </div>
          )}
          {field(
            'confirmPassword',
            'Confirm password',
            true,
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              className="form-control auth-input"
              value={form.confirmPassword}
              onChange={handleChange}
              minLength={8}
              required
            />
          )}
        </div>

        <div className="auth-register-actions">
          <Captcha onToken={setCaptchaToken} resetKey={captchaResetKey} />
          <button
            type="submit"
            className="btn auth-btn-primary w-100"
            disabled={loading || (Boolean(RECAPTCHA_SITE_KEY) && !captchaToken)}
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </div>
      </form>

      <p className="auth-switch-link text-center auth-register-footer-link">
        Already have an account?{' '}
        <Link to="/login" className="auth-link-accent">
          Sign In
        </Link>
      </p>

      <div className="auth-divider auth-register-divider">
        <span>OR</span>
      </div>

      <button type="button" className="btn auth-btn-google w-100" onClick={handleGoogleSignUp}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
          <path fill="#fbbc05" d="M43.6 20.5H42V20H24v8h11.3c-1.3 3.5-4.9 6-9.3 6-5.5 0-10-4.5-10-10s4.5-10 10-10c2.6 0 5 1 6.8 2.6l5.7-5.7C34.4 7.5 29.5 5 24 5 12.8 5 4 13.8 4 25s8.8 20 20 20 20-8.8 20-20c0-1.3-.1-2.5-.4-3.5z" />
          <path fill="#518ef8" d="M6.3 14.7l6.6 4.8C14.8 16 19 13 24 13c2.6 0 5 1 6.8 2.6l5.7-5.7C34.4 7.5 29.5 5 24 5 16.4 5 9.5 9.6 6.3 14.7z" />
          <path fill="#28b446" d="M24 43c5.4 0 10-2.2 13.3-5.8l-6.2-5.1c-2 1.4-4.5 2.2-7.1 2.2-4.4 0-8.1-2.8-9.4-6.7l-6.7 5.2C9.6 38.7 16.3 43 24 43z" />
          <path fill="#f14336" d="M43.6 20.5H42V20H24v8h11.3c-1.1 2.8-3.2 5.1-6 6.5v5.2C35 36.7 39 31.6 43.6 20.5z" />
        </svg>
        Sign up with Google
      </button>
    </AuthLayout>
  );
};

export default Register;
