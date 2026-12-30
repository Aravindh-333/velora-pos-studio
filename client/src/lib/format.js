export { rupees } from '../../../shared/pricing.js';

/** Rupees without paise, for large tiles. */
export const wholeRupees = (paise) => `${paise < 0 ? '-' : ''}₹${Math.round(Math.abs(paise || 0) / 100).toLocaleString('en-IN')}`;

export const toPaise = (value) => Math.round(Number(value || 0) * 100);
export const fromPaise = (value) => (value ?? 0) / 100;

/** Short form for chart axes and tiles: ₹1.2L, ₹45K. */
export const shortRupees = (paise) => {
  const value = (paise || 0) / 100;
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${+(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${+(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${+(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

export const dateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Never';
export const clock = (value) => (value ? new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');
export const clock24 = (value) =>
  value ? new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '';
export const isoDate = (date = new Date()) => date.toLocaleDateString('en-CA');
export const daysAgo = (days) => isoDate(new Date(Date.now() - days * 86400e3));
