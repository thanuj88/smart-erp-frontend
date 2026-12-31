import { useEffect, useState } from 'react';
import { customerService } from '../services';

export function useCustomerPhoneMatch(phone, enabled) {
  const [status, setStatus] = useState('idle');
  const [customer, setCustomer] = useState(null);

  useEffect(() => {
    if (!enabled) {
      setStatus('idle');
      setCustomer(null);
      return undefined;
    }
    const trimmed = String(phone || '').trim();
    const digits = trimmed.replace(/\D/g, '');
    if (!trimmed || digits.length < 7) {
      setStatus('idle');
      setCustomer(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setStatus('loading');
      try {
        const found = await customerService.lookupByPhone(trimmed);
        if (cancelled) return;
        setCustomer(found || null);
        setStatus(found ? 'matched' : 'none');
      } catch (err) {
        if (cancelled) return;
        setCustomer(null);
        setStatus(err.response?.status === 404 ? 'none' : 'idle');
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone, enabled]);

  return { status, customer };
}
