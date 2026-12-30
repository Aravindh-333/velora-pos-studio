import { useState } from 'react';
import { IndianRupee, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { post, remove } from '../../lib/api.js';
import { rupees, toPaise, isoDate } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { run } from '../../lib/toast.js';
import { DataTable, FormModal, Page, Stat } from '../../components/ui.jsx';
import ChartCard from '../../components/charts/ChartCard.jsx';
import { COLORS, columns } from '../../components/charts/options.js';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const EXPENSE_FIELDS = [
  { name: 'category', label: 'Category (rent, salary, power…)', required: true },
  { name: 'amount', label: 'Amount ₹', type: 'number', step: '0.01', required: true },
  { name: 'spent_on', label: 'Date', type: 'date', required: true },
  { name: 'note', label: 'Note' },
];

export default function Money() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, reload] = useData('/money?year=' + year, { months: [], list: [] });
  const [adding, setAdding] = useState(false);
  const total = (key) => data.months.reduce((sum, m) => sum + m[key], 0);
  const amount = (label, key) => ({ label, num: true, render: (r) => rupees(r[key]) });
  const labels = data.months.map((m) => MONTHS[m.month - 1]);
  const profit = total('profit');
  const hasData = data.months.some((m) => m.sales || m.invested || m.profit);

  const removeExpense = async (id) => {
    if (window.confirm('Delete this expense?') && (await run(() => remove(`/expenses/${id}`), 'Deleted'))) reload();
  };

  return (
    <Page
      title="Profit and loss"
      subtitle="Sales are shown without GST"
      actions={
        <>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
            {[0, 1, 2, 3].map((i) => (
              <option key={i}>{new Date().getFullYear() - i}</option>
            ))}
          </select>
          <button className="primary" onClick={() => setAdding(true)}>
            <Plus size={17} /> Add expense
          </button>
        </>
      }
    >
      <div className="stats">
        <Stat label="Revenue" value={rupees(total('sales'))} icon={IndianRupee} tone="gold" />
        <Stat label="Invested (purchases and expenses)" value={rupees(total('invested'))} icon={Wallet} />
        <Stat
          label={profit >= 0 ? 'Profit' : 'Loss'}
          value={rupees(Math.abs(profit))}
          icon={profit >= 0 ? TrendingUp : TrendingDown}
          tone={profit >= 0 ? 'green' : 'coral'}
        />
      </div>
      <div className="dash-grid">
        <ChartCard
          className="span-6"
          title="Revenue and investment"
          headings={['Month', 'Revenue', 'Invested']}
          data={hasData ? data.months.map((m) => [MONTHS[m.month - 1], rupees(m.sales), rupees(m.invested)]) : []}
          option={columns(labels, [
            { name: 'Revenue', values: data.months.map((m) => m.sales), color: COLORS[0] },
            { name: 'Invested', values: data.months.map((m) => m.invested), color: COLORS[1] },
          ])}
          empty="Nothing recorded this year"
        />
        <ChartCard
          className="span-6"
          title="Profit or loss by month"
          hint="Green is profit, orange is loss"
          headings={['Month', 'Profit']}
          data={hasData ? data.months.map((m) => [MONTHS[m.month - 1], rupees(m.profit)]) : []}
          option={columns(labels, [
            {
              name: 'Profit',
              values: data.months.map((m) => ({ value: m.profit, itemStyle: { color: m.profit < 0 ? COLORS[4] : COLORS[2] } })),
            },
          ])}
          empty="Nothing recorded this year"
        />
      </div>
      <DataTable
        rows={data.months}
        columns={[
          { label: 'Month', render: (r) => MONTHS[r.month - 1] },
          amount('Revenue', 'sales'),
          amount('Cost of goods', 'goods'),
          amount('Expenses', 'expenses'),
          amount('Incentives', 'incentive'),
          amount('Gifts', 'gifts'),
          amount('Damage and loss', 'losses'),
          amount('Profit', 'profit'),
          amount('Invested', 'invested'),
        ]}
      />
      <h2>Expenses</h2>
      <DataTable
        rows={data.list}
        columns={[
          { label: 'Date', key: 'spent_on' },
          { label: 'Category', key: 'category' },
          { label: 'Note', key: 'note' },
          amount('Amount', 'amount'),
          { label: '', render: (r) => <button onClick={() => removeExpense(r.id)}>Delete</button> },
        ]}
      />
      {adding && (
        <FormModal
          title="Add expense"
          fields={EXPENSE_FIELDS}
          initial={{ spent_on: isoDate(), category: 'Rent' }}
          onClose={() => setAdding(false)}
          onSubmit={async (values) => {
            await post('/expenses', { ...values, amount: toPaise(values.amount) });
            reload();
          }}
        />
      )}
    </Page>
  );
}
