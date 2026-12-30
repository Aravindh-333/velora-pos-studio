import { useState } from 'react';
import { PackageMinus, PackagePlus, PackageX, Truck, Boxes } from 'lucide-react';
import { post } from '../../lib/api.js';
import { dateTime, toPaise } from '../../lib/format.js';
import { useData, useScanner } from '../../lib/hooks.js';
import { run, toast } from '../../lib/toast.js';
import { Badge, DataTable, Page, SearchBox } from '../../components/ui.jsx';

const ACTIONS = [
  ['receive', 'Goods received', 'Adds stock', PackagePlus],
  ['add', 'Count is higher', 'Adds stock', Boxes],
  ['remove', 'Count is lower', 'Removes stock', PackageMinus],
  ['damage', 'Damaged', 'Removes stock', PackageX],
  ['supplier_return', 'Return to supplier', 'Removes stock', Truck],
];
const EMPTY = { qty: '', cost: '', reason: '' };

export default function Stock() {
  const [items, reloadItems] = useData('/variants');
  const [moves, reloadMoves] = useData('/stock/movements');
  const [type, setType] = useState('receive');
  const [itemId, setItemId] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [filter, setFilter] = useState('');
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  useScanner((code) => {
    const found = items.find((i) => i.barcode === code || i.sku.toUpperCase() === code.toUpperCase());
    if (!found) return toast(`Unknown barcode ${code}`, 'bad');
    setItemId(String(found.id));
    setFilter('');
  });

  const selected = items.find((i) => i.id === Number(itemId));
  const options = items.filter(
    (i) => i.id === selected?.id || `${i.name} ${i.sku} ${i.barcode} ${i.color} ${i.size}`.toLowerCase().includes(filter.toLowerCase()),
  );

  const submit = async (event) => {
    event.preventDefault();
    const body = {
      variantId: Number(itemId),
      type,
      qty: Number(form.qty),
      reason: form.reason,
      cost: form.cost === '' ? '' : toPaise(form.cost),
    };
    if (await run(() => post('/stock', body), 'Stock updated')) {
      setForm(EMPTY);
      reloadItems();
      reloadMoves();
    }
  };

  return (
    <Page
      title="Stock"
      subtitle={`${items.reduce((sum, i) => sum + i.stock, 0)} pieces across ${items.length} items. Scan a tag to select it.`}
    >
      <div className="action-tiles" role="group" aria-label="Stock action">
        {ACTIONS.map(([id, label, note, Icon]) => (
          <button key={id} className={type === id ? 'on' : ''} aria-pressed={type === id} onClick={() => setType(id)}>
            <Icon size={24} />
            <b>{label}</b>
            <small>{note}</small>
          </button>
        ))}
      </div>
      <form className="panel form-grid three" onSubmit={submit}>
        <label>
          Find item
          <SearchBox value={filter} onChange={setFilter} placeholder="Name, SKU or barcode" />
        </label>
        <label>
          Item
          <select required value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Choose…</option>
            {options.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} {i.size} {i.color} ({i.stock} left) {i.sku}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantity
          <input type="number" min="1" required value={form.qty} onChange={set('qty')} />
        </label>
        {type === 'receive' && (
          <label>
            New cost price ₹ (optional)
            <input type="number" min="0" step="0.01" value={form.cost} onChange={set('cost')} />
          </label>
        )}
        <label>
          Reason or supplier
          <input required={!['receive', 'add'].includes(type)} value={form.reason} onChange={set('reason')} />
        </label>
        <button className="primary">Update stock{selected ? ` (now ${selected.stock})` : ''}</button>
      </form>
      <h2>Recent movements</h2>
      <DataTable
        rows={moves}
        columns={[
          { label: 'When', render: (r) => dateTime(r.at) },
          { label: 'Item', render: (r) => `${r.name} ${r.size} ${r.color}` },
          { label: 'Type', render: (r) => r.type.replaceAll('_', ' ') },
          {
            label: 'Quantity',
            num: true,
            render: (r) => (
              <Badge tone={r.qty > 0 ? 'good' : 'bad'}>
                {r.qty > 0 ? '+' : ''}
                {r.qty}
              </Badge>
            ),
          },
          { label: 'Balance', num: true, key: 'stock_after' },
          { label: 'Reason', key: 'reason' },
          { label: 'User', key: 'user' },
        ]}
      />
    </Page>
  );
}
