import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { post, put } from '../../lib/api.js';
import { rupees, isoDate } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { run } from '../../lib/toast.js';
import { Avatar, Badge, DataTable, FormModal, Page, Tilt } from '../../components/ui.jsx';
import TagModal from '../../components/TagModal.jsx';

const FIELDS = [
  { name: 'name', label: 'Name', required: true },
  { name: 'phone', label: 'Phone' },
  { name: 'designation', label: 'Job (Salesman, Cashier, Tailor…)' },
  { name: 'sells', label: 'Can be picked as salesman on a bill', type: 'checkbox' },
];

export default function Staff({ me }) {
  const [month, setMonth] = useState(isoDate().slice(0, 7));
  const [staff, reload] = useData('/salesmen?month=' + month);
  const [editing, setEditing] = useState(null);
  const [card, setCard] = useState(null);

  const save = async (values) => {
    await (values.id ? put(`/salesmen/${values.id}`, values) : post('/salesmen', values));
    reload();
  };
  const pay = async (person) => {
    if (!window.confirm(`Mark ${rupees(person.payout)} as paid to ${person.name} for ${month}?`)) return;
    if (await run(() => post(`/salesmen/${person.id}/payout`, { month }), 'Marked as paid')) reload();
  };

  return (
    <Page
      title="Staff and incentives"
      subtitle="Each person has one barcode card for billing and attendance"
      actions={
        <>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
          <button className="primary" onClick={() => setEditing({ active: true, sells: true, designation: 'Salesman' })}>
            <UserPlus size={17} /> Add person
          </button>
        </>
      }
    >
      <div className="cards">
        {staff.map((p) => (
          <Tilt key={p.id} className={`panel id-card${p.active ? '' : ' off'}`}>
            <Avatar name={p.name} large />
            <h3>{p.name}</h3>
            <small>
              {p.designation}, {p.code}
              <br />
              {p.phone || 'No phone'}
            </small>
            <Badge tone={p.active ? 'good' : 'bad'}>{p.active ? 'Active' : 'Inactive'}</Badge>
            <div className="row center">
              <button onClick={() => setCard(p)}>Barcode card</button>
              <button onClick={() => setEditing(p)}>Edit</button>
              <button onClick={() => run(() => save({ ...p, active: !p.active }))}>{p.active ? 'Deactivate' : 'Activate'}</button>
            </div>
          </Tilt>
        ))}
      </div>
      {!staff.length && <p className="empty">No staff yet. Add the first person.</p>}

      <h2>Monthly performance</h2>
      <DataTable
        rows={staff.filter((p) => p.sells)}
        columns={[
          { label: 'Code', key: 'code' },
          { label: 'Name', key: 'name' },
          { label: 'Bills', num: true, key: 'bills' },
          { label: 'Net sales', num: true, render: (r) => rupees(r.sales) },
          { label: 'Average bill', num: true, render: (r) => rupees(r.bills ? Math.round(r.sales / r.bills) : 0) },
          { label: 'Points', num: true, key: 'points' },
          { label: 'Incentive', num: true, render: (r) => rupees(r.payout) },
          {
            label: 'Payout',
            render: (r) => {
              if (r.paid != null) return <Badge tone="good">Paid {rupees(r.paid)}</Badge>;
              if (me.user.role === 'owner' && r.payout > 0) return <button onClick={() => pay(r)}>Mark paid</button>;
              return 'Nothing due';
            },
          },
        ]}
      />
      {editing && (
        <FormModal
          title={editing.id ? 'Edit person' : 'Add person'}
          fields={FIELDS}
          initial={editing}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}
      {card && <TagModal title={card.name} sub={`${card.designation}, ${me.shop.name}`} code={card.code} onClose={() => setCard(null)} />}
    </Page>
  );
}
