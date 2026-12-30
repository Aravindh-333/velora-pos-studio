import { useState } from 'react';
import { Gift, Plus } from 'lucide-react';
import { post, put } from '../../lib/api.js';
import { rupees, toPaise, fromPaise } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { run } from '../../lib/toast.js';
import { Badge, FormModal, Page, Tilt } from '../../components/ui.jsx';

const FIELDS = [
  { name: 'name', label: 'Gift name', required: true },
  { name: 'points_cost', label: 'Points needed', type: 'number', required: true },
  { name: 'stock', label: 'Stock', type: 'number', required: true },
  { name: 'cost', label: 'Gift cost to the shop ₹', type: 'number', step: '0.01' },
  { name: 'active', label: 'Active', type: 'checkbox' },
];

export default function Gifts({ me }) {
  const [gifts, reload] = useData('/gifts');
  const [editing, setEditing] = useState(null);
  const [giving, setGiving] = useState(null);
  const manage = ['owner', 'manager'].includes(me.user.role);

  const save = async (values) => {
    const body = { ...values, points_cost: Number(values.points_cost), stock: Number(values.stock), cost: toPaise(values.cost) };
    await (values.id ? put(`/gifts/${values.id}`, body) : post('/gifts', body));
    reload();
  };
  const toggle = async (gift) => {
    await run(() => put(`/gifts/${gift.id}`, { ...gift, active: !gift.active }));
    reload();
  };

  return (
    <Page
      title="Gift catalogue"
      subtitle="Customers exchange points for a free gift"
      actions={
        manage && (
          <button className="primary" onClick={() => setEditing({ points_cost: me.shop.settings.giftPoints, active: true, stock: 0 })}>
            <Plus size={17} /> New gift
          </button>
        )
      }
    >
      <div className="cards">
        {gifts.map((g, i) => (
          <Tilt key={g.id} className={`panel gift tone-${i % 5}${g.active ? '' : ' off'}`}>
            <span className="gift-art">
              <Gift size={40} aria-hidden="true" />
            </span>
            <h3>{g.name}</h3>
            <p>
              <b className="big-number">{g.points_cost}</b> points
            </p>
            <div className="row between">
              <Badge tone={g.stock ? 'good' : 'bad'}>{g.stock} in stock</Badge>
              <small>{g.redeemed} redeemed</small>
            </div>
            {manage && <small>Cost to shop {rupees(g.cost)}</small>}
            <div className="row">
              {g.active && (
                <button className="primary" onClick={() => setGiving(g)}>
                  Give to customer
                </button>
              )}
              {manage && (
                <>
                  <button onClick={() => setEditing({ ...g, cost: fromPaise(g.cost) })}>Edit</button>
                  <button onClick={() => toggle(g)}>{g.active ? 'Disable' : 'Enable'}</button>
                </>
              )}
            </div>
          </Tilt>
        ))}
      </div>
      {!gifts.length && <p className="empty">No gifts yet. Add the first one.</p>}
      {editing && (
        <FormModal
          title={editing.id ? 'Edit gift' : 'New gift'}
          fields={FIELDS}
          initial={editing}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}
      {giving && (
        <FormModal
          title={`Give ${giving.name} for ${giving.points_cost} points`}
          submit="Redeem"
          success="Gift given"
          fields={[{ name: 'phone', label: 'Customer mobile number', required: true }]}
          onSubmit={async (values) => {
            await post(`/gifts/${giving.id}/redeem`, values);
            reload();
          }}
          onClose={() => setGiving(null)}
        />
      )}
    </Page>
  );
}
