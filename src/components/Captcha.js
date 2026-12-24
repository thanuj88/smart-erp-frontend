import { useEffect } from 'react';

export const RECAPTCHA_SITE_KEY = process.env.REACT_APP_RECAPTCHA_SITE_KEY || '';

const SCRIPT_SRC = RECAPTCHA_SITE_KEY
  ? `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(RECAPTCHA_SITE_KEY)}`
  : '';
let scriptPromise = null;

function loadRecaptcha() {
  if (window.grecaptcha && window.grecaptcha.execute) return Promise.resolve(window.grecaptcha);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => window.grecaptcha.ready(() => resolve(window.grecaptcha));
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Could not load reCAPTCHA'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * Get a reCAPTCHA v3 token for `action`. Returns undefined when no site key is configured
 * (local development). Throws if the script or execute call fails.
 */
export async function getCaptchaToken(action = 'submit') {
  if (!RECAPTCHA_SITE_KEY) return undefined;
  const grecaptcha = await loadRecaptcha();
  const token = await grecaptcha.execute(RECAPTCHA_SITE_KEY, { action });
  if (!token) throw new Error('Could not complete reCAPTCHA');
  return token;
}

/**
 * Loads reCAPTCHA v3 when REACT_APP_RECAPTCHA_SITE_KEY is set. Google draws the badge;
 * this component renders nothing of its own. Tokens are fetched on submit via getCaptchaToken.
 */
const Captcha = () => {
  useEffect(() => {
    if (!RECAPTCHA_SITE_KEY) return undefined;
    loadRecaptcha().catch(() => {});
    return undefined;
  }, []);

  return null;
};

export default Captcha;
