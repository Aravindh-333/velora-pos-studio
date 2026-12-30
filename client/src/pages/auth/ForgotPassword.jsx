import { useState } from 'react';
import { post } from '../../lib/api.js';
import { go } from '../../lib/hooks.js';
import { run, toast } from '../../lib/toast.js';
import AuthLayout from './AuthLayout.jsx';
import { AccountFields, CodeInput, PasswordInput, useAccountFields, useCountdown } from './fields.jsx';

export default function ForgotPassword() {
  const [account, setAccount] = useAccountFields();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, startWait] = useCountdown();

  const sendCode = async () => {
    if (await run(() => post('/auth/otp/request', { ...account, purpose: 'reset' }))) {
      setSent(true);
      startWait();
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    if (!sent) {
      await sendCode();
    } else if (password !== again) {
      toast('The two passwords do not match', 'bad');
    } else if (await run(() => post('/auth/otp/reset', { ...account, code, password }), 'Password changed. Sign in with it now.')) {
      go('login');
    }
    setBusy(false);
  };

  return (
    <AuthLayout
      title="Reset password"
      subtitle={sent ? 'Enter the code from your email' : 'We email a code to the address saved on your login'}
    >
      <form onSubmit={submit}>
        <AccountFields
          value={account}
          onChange={(next) => {
            setAccount(next);
            setSent(false);
          }}
        />
        {sent && (
          <>
            <p className="notice">No email after a minute? Ask the shop owner to reset your password in Users and logins.</p>
            <CodeInput value={code} onChange={setCode} />
            <PasswordInput
              label="New password (8+ letters and numbers)"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
            />
            <PasswordInput label="Type it again" value={again} onChange={setAgain} autoComplete="new-password" />
          </>
        )}
        <button className="primary big" disabled={busy}>
          {busy ? 'Please wait…' : sent ? 'Change password' : 'Email me a code'}
        </button>
        <div className="row between">
          <a href="#/login">Back to sign in</a>
          {sent && (
            <button type="button" className="link" disabled={wait > 0} onClick={sendCode}>
              {wait ? `Send again in ${wait}s` : 'Send again'}
            </button>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}
