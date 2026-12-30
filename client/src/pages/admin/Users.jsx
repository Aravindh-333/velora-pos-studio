import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { patch, post } from '../../lib/api.js';
import { dateTime } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { run } from '../../lib/toast.js';
import { Avatar, Badge, DataTable, FormModal, Page } from '../../components/ui.jsx';

const NEW_FIELDS = [
  { name: 'full_name', label: 'Full name', required: true },
  { name: 'login_id', label: 'Login ID', required: true },
  {
    name: 'role',
    label: 'Role',
    type: 'select',
    required: true,
    options: [
      ['manager', 'Manager'],
      ['cashier', 'Cashier'],
      ['stock', 'Stock keeper'],
    ],
  },
  { name: 'email', label: 'Email (for sign-in codes)', type: 'email' },
  { name: 'password', label: 'Temporary password', type: 'password', required: true },
];

export default function Users() {
  const [users, reload] = useData('/users');
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [emailing, setEmailing] = useState(null);
  const update = async (id, body) => {
    await patch(`/users/${id}`, body);
    reload();
  };

  return (
    <Page
      title="Users and logins"
      subtitle="Only the owner can create or disable logins"
      actions={
        <button className="primary" onClick={() => setAdding(true)}>
          <UserPlus size={17} /> Create login
        </button>
      }
    >
      <DataTable
        rows={users}
        columns={[
          {
            label: 'Name',
            render: (r) => (
              <span className="person">
                <Avatar name={r.full_name} />
                {r.full_name}
              </span>
            ),
          },
          { label: 'Login ID', key: 'login_id' },
          { label: 'Email', render: (r) => r.email || 'Not set' },
          { label: 'Role', render: (r) => <Badge>{r.role}</Badge> },
          { label: 'Status', render: (r) => <Badge tone={r.active ? 'good' : 'bad'}>{r.active ? 'Active' : 'Disabled'}</Badge> },
          { label: 'Last sign in', render: (r) => dateTime(r.last_login) },
          {
            label: '',
            render: (r) =>
              r.role !== 'owner' && (
                <div className="row nowrap">
                  <button onClick={() => setEmailing(r)}>Email</button>
                  <button onClick={() => setResetting(r)}>Reset password</button>
                  <button onClick={() => run(() => update(r.id, { active: !r.active }))}>{r.active ? 'Disable' : 'Enable'}</button>
                </div>
              ),
          },
        ]}
      />
      {adding && (
        <FormModal
          title="Create login"
          fields={NEW_FIELDS}
          onClose={() => setAdding(false)}
          onSubmit={async (values) => {
            await post('/users', values);
            reload();
          }}
        />
      )}
      {emailing && (
        <FormModal
          title={`Email for ${emailing.login_id}`}
          fields={[{ name: 'email', label: 'Email', type: 'email' }]}
          initial={{ email: emailing.email || '' }}
          onClose={() => setEmailing(null)}
          onSubmit={(values) => update(emailing.id, { email: values.email })}
        />
      )}
      {resetting && (
        <FormModal
          title={`Reset password for ${resetting.login_id}`}
          fields={[{ name: 'password', label: 'New temporary password', type: 'password', required: true }]}
          onClose={() => setResetting(null)}
          onSubmit={(values) => update(resetting.id, values)}
        />
      )}
    </Page>
  );
}
