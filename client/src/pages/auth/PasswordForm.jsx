import { useState } from 'react';
import { post } from '../../lib/api.js';
import { run } from '../../lib/toast.js';
import { PasswordInput } from './fields.jsx';

export default function PasswordForm({ onDone }) {
  const empty = { current: '', next: '', again: '' };
  const [form, setForm] = useState(empty);
  const submit = async (event) => {
    event.preventDefault();
    const ok = await run(async () => {
      if (form.next !== form.again) throw new Error('The two new passwords do not match');
      await post('/auth/password', form);
    }, 'Password changed');
    if (ok) {
      setForm(empty);
      onDone?.();
    }
  };
  const set = (key) => (value) => setForm({ ...form, [key]: value });
  return (
    <form onSubmit={submit}>
      <PasswordInput label="Current password" value={form.current} onChange={set('current')} />
      <PasswordInput label="New password (8+ letters and numbers)" value={form.next} onChange={set('next')} autoComplete="new-password" />
      <PasswordInput label="Type it again" value={form.again} onChange={set('again')} autoComplete="new-password" />
      <button className="primary big">Change password</button>
    </form>
  );
}
