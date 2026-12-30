import { useCallback, useEffect, useState } from 'react';
import { LogOut, Plus, RefreshCw } from 'lucide-react';
import { api, patch, post } from '../../lib/api.js';
import { dateTime } from '../../lib/format.js';
import { run } from '../../lib/toast.js';
import { Badge, DataTable, FormModal, Page } from '../../components/ui.jsx';
import AuthLayout from '../auth/AuthLayout.jsx';

const SHOP_FIELDS = [
  { name: 'code', label: 'Shop code', required: true },
  { name: 'name', label: 'Shop name', required: true },
  { name: 'ownerName', label: 'Owner name', required: true },
  { name: 'ownerLogin', label: 'Owner login ID', required: true },
  { name: 'ownerEmail', label: 'Owner email', type: 'email' },
  { name: 'ownerPassword', label: 'Temporary password', required: true },
  { name: 'expires', label: 'Licence until (optional)', type: 'date' },
];

function VendorLogin({ onDone }) {
  const [form, setForm] = useState({ loginId: '', password: '', otp: '' });
  const submit = async (event) => {
    event.preventDefault();
    if (await run(() => post('/vendor/login', form))) onDone();
  };
  return (
    <AuthLayout title="Vendor console" subtitle="For the software owner only">
      <form onSubmit={submit}>
        {[
          ['loginId', 'Vendor ID', 'text'],
          ['password', 'Password', 'password'],
          ['otp', '6-digit authenticator code', 'text'],
        ].map(([key, label, type]) => (
          <label key={key}>
            {label}
            <input
              type={type}
              required
              value={form[key]}
              inputMode={key === 'otp' ? 'numeric' : undefined}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </label>
        ))}
        <button className="primary big">Sign in</button>
      </form>
    </AuthLayout>
  );
}

export default function Vendor() {
  const [data, setData] = useState(undefined);
  const [modal, setModal] = useState(null);
  const load = useCallback(async () => {
    try {
      setData({ shops: await api('/vendor/shops'), events: await api('/vendor/events') });
    } catch {
      setData(null);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (data === undefined) return <div className="splash">Loading…</div>;
  if (!data) return <VendorLogin onDone={load} />;

  const setStatus = async (shop) => {
    await run(() => patch(`/vendor/shops/${shop.id}`, { status: shop.status === 'active' ? 'suspended' : 'active' }));
    load();
  };
  const signOut = async () => {
    await run(() => post('/vendor/logout'));
    setData(null);
  };

  return (
    <main className="solo">
      <Page
        title="Vendor console"
        subtitle="Licences and security. No customer or sales data is shown here."
        actions={
          <>
            <button className="primary" onClick={() => setModal({ type: 'new' })}>
              <Plus size={17} /> New shop
            </button>
            <button onClick={load}>
              <RefreshCw size={16} /> Refresh
            </button>
            <button onClick={signOut}>
              <LogOut size={16} /> Sign out
            </button>
          </>
        }
      >
        <DataTable
          rows={data.shops}
          columns={[
            { label: 'Code', key: 'code' },
            { label: 'Shop', key: 'name' },
            { label: 'Users', key: 'users' },
            { label: 'Last sign in', render: (r) => dateTime(r.last_login) },
            { label: 'Licence until', render: (r) => r.license_expires || 'No end date' },
            { label: 'Status', render: (r) => <Badge tone={r.status === 'active' ? 'good' : 'bad'}>{r.status}</Badge> },
            {
              label: '',
              render: (r) => (
                <div className="row nowrap">
                  <button onClick={() => setModal({ type: 'licence', shop: r })}>Licence</button>
                  <button onClick={() => setModal({ type: 'reset', shop: r })}>Reset owner</button>
                  <button onClick={() => setStatus(r)}>{r.status === 'active' ? 'Suspend' : 'Activate'}</button>
                </div>
              ),
            },
          ]}
        />
        <h2>Security events</h2>
        <DataTable
          rows={data.events}
          columns={[
            { label: 'When', render: (r) => dateTime(r.at) },
            { label: 'Shop', key: 'shop' },
            { label: 'Event', render: (r) => r.kind.replaceAll('_', ' ') },
            { label: 'Level', render: (r) => <Badge tone={r.severity === 'info' ? 'good' : 'bad'}>{r.severity}</Badge> },
            { label: 'Login', key: 'login_id' },
            { label: 'IP address', key: 'ip' },
            { label: 'Device', render: (r) => <small className="wrap">{r.user_agent}</small> },
          ]}
        />
        {modal?.type === 'new' && (
          <FormModal
            title="New shop"
            fields={SHOP_FIELDS}
            onClose={() => setModal(null)}
            onSubmit={async (values) => {
              await post('/vendor/shops', values);
              load();
            }}
          />
        )}
        {modal?.type === 'licence' && (
          <FormModal
            title={`Licence for ${modal.shop.name}`}
            fields={[{ name: 'expires', label: 'Valid until (blank means no end date)', type: 'date' }]}
            initial={{ expires: modal.shop.license_expires || '' }}
            onClose={() => setModal(null)}
            onSubmit={async (values) => {
              await patch(`/vendor/shops/${modal.shop.id}`, values);
              load();
            }}
          />
        )}
        {modal?.type === 'reset' && (
          <FormModal
            title={`Reset owner password for ${modal.shop.name}`}
            fields={[{ name: 'password', label: 'Temporary password', required: true }]}
            onClose={() => setModal(null)}
            onSubmit={(values) => post(`/vendor/shops/${modal.shop.id}/reset-owner`, values)}
          />
        )}
      </Page>
    </main>
  );
}
