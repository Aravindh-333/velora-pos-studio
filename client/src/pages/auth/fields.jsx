import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const remembered = () => {
  try {
    return localStorage.getItem('shopCode') || '';
  } catch {
    return '';
  }
};
export const rememberShop = (code) => {
  try {
    localStorage.setItem('shopCode', code);
  } catch {
    /* private browsing */
  }
};
export const useAccountFields = () => useState(() => ({ shopCode: remembered(), loginId: '' }));

export function AccountFields({ value, onChange }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <>
      <label>
        Shop code
        <input value={value.shopCode} onChange={set('shopCode')} required autoCapitalize="characters" autoComplete="organization" />
      </label>
      <label>
        Login ID
        <input value={value.loginId} onChange={set('loginId')} required autoCapitalize="none" autoComplete="username" />
      </label>
    </>
  );
}

export function PasswordInput({ label, value, onChange, autoComplete = 'current-password' }) {
  const [show, setShow] = useState(false);
  return (
    <label>
      {label}
      <span className="input-with-button">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          autoComplete={autoComplete}
        />
        <button type="button" className="icon" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </label>
  );
}

export function CodeInput({ value, onChange }) {
  return (
    <label>
      6-digit code
      <input
        className="code-input"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        required
        autoFocus
      />
    </label>
  );
}

/** Seconds left before another code may be requested. */
export function useCountdown() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!seconds) return undefined;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return [seconds, () => setSeconds(60)];
}
