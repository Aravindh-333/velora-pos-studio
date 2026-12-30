import { useMemo, useRef, useState } from 'react';
import {
  Boxes,
  IndianRupee,
  Package,
  Percent,
  ReceiptText,
  RefreshCw,
  Shirt,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { rupees, wholeRupees, shortRupees, isoDate, daysAgo } from '../lib/format.js';
import { useData } from '../lib/hooks.js';
import { Chips, Page, Tilt } from '../components/ui.jsx';
import ChartCard from '../components/charts/ChartCard.jsx';
import { COLORS, WEEKDAYS, columns, donut, heatmap, horizontalBars, topSlices, trend } from '../components/charts/options.js';

const PERIODS = [
  ['today', 'Today', 0],
  ['week', '7 days', 6],
  ['month', '30 days', 29],
  ['quarter', '90 days', 89],
  ['year', '12 months', 364],
];

function Kpi({ label, value, now, before, icon: Icon, tone, lowerIsBetter, note }) {
  const change = before ? ((now - before) / Math.abs(before)) * 100 : null;
  const good = lowerIsBetter ? change <= 0 : change >= 0;
  const Arrow = change >= 0 ? TrendingUp : TrendingDown;
  return (
    <Tilt className={`kpi tone-${tone}`}>
      <span className="kpi-icon">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span>{label}</span>
      <strong>{value}</strong>
      {note ? (
        <small>{note}</small>
      ) : change === null ? (
        <small>No earlier figure</small>
      ) : Math.round(change) === 0 ? (
        <small>Same as before</small>
      ) : (
        <small className={good ? 'up' : 'down'}>
          <Arrow size={14} /> {Math.abs(change).toFixed(0)}% {change >= 0 ? 'higher' : 'lower'} than before
        </small>
      )}
    </Tilt>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState('month');
  const [range, setRange] = useState({ from: daysAgo(29), to: isoDate() });
  const [category, setCategory] = useState('');
  const [staff, setStaff] = useState(null);
  const hues = useRef(new Map());

  const query = new URLSearchParams({ ...range, category, staff: staff?.id || '' }).toString();
  const [data, reload, loading] = useData(`/analytics?${query}`, null);

  const choosePeriod = (id) => {
    setPeriod(id);
    const days = PERIODS.find((p) => p[0] === id)[2];
    setRange({ from: daysAgo(days), to: isoDate() });
  };
  const setDate = (key) => (e) => {
    if (!e.target.value) return;
    setPeriod('custom');
    setRange({ ...range, [key]: e.target.value });
  };

  const options = useMemo(() => data && buildOptions(data, category, staff?.id, hues.current), [data, category, staff]);

  if (!data) {
    return (
      <Page title="Dashboard">
        <p className="empty">Loading your figures…</p>
      </Page>
    );
  }

  const { kpi, previous, attendance, stockHealth, loyalty } = data;
  const owner = kpi.profit !== undefined;
  const average = (k) => (k.bills ? Math.round(k.sales / k.bills) : 0);
  const stockUnits = data.stock.reduce((sum, s) => sum + s.units, 0);
  const stockValue = data.stock.reduce((sum, s) => sum + s.value, 0);

  return (
    <Page
      title="Business dashboard"
      subtitle="Click a category or a salesman in the charts to filter everything"
      actions={
        <button onClick={reload} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} /> Refresh
        </button>
      }
    >
      <div className="panel slicers">
        <Chips label="Period" value={period} onChange={choosePeriod} options={PERIODS.map(([id, label]) => [id, label])} />
        <label className="inline">
          From
          <input type="date" value={range.from} max={range.to} onChange={setDate('from')} />
        </label>
        <label className="inline">
          To
          <input type="date" value={range.to} min={range.from} onChange={setDate('to')} />
        </label>
        {category && (
          <button className="filter-chip" onClick={() => setCategory('')}>
            {category} <X size={14} />
          </button>
        )}
        {staff && (
          <button className="filter-chip" onClick={() => setStaff(null)}>
            {staff.name} <X size={14} />
          </button>
        )}
      </div>

      <div className="kpis">
        <Kpi label="Item sales" icon={IndianRupee} tone={0} value={wholeRupees(kpi.sales)} now={kpi.sales} before={previous.sales} />
        {owner && (
          <Kpi label="Gross profit" icon={Wallet} tone={2} value={wholeRupees(kpi.profit)} now={kpi.profit} before={previous.profit} />
        )}
        <Kpi label="Bills" icon={ReceiptText} tone={3} value={kpi.bills} now={kpi.bills} before={previous.bills} />
        <Kpi label="Pieces sold" icon={Shirt} tone={4} value={kpi.units} now={kpi.units} before={previous.units} />
        <Kpi label="Average bill" icon={Boxes} tone={1} value={wholeRupees(average(kpi))} now={average(kpi)} before={average(previous)} />
        <Kpi
          label="Discounts given"
          icon={Percent}
          tone={4}
          value={wholeRupees(kpi.discounts)}
          now={kpi.discounts}
          before={previous.discounts}
          lowerIsBetter
        />
        <Kpi label="Customers served" icon={Users} tone={2} value={kpi.customers} now={kpi.customers} before={previous.customers} />
        <Kpi label="Stock in hand" icon={Package} tone={3} value={wholeRupees(stockValue)} note={`${stockUnits} pieces at selling price`} />
      </div>

      <div className="dash-grid">
        <ChartCard
          className="span-8"
          title={owner ? 'Sales and gross profit' : 'Sales'}
          hint={data.unit === 'day' ? 'By day' : 'By month'}
          headings={owner ? ['Period', 'Sales', 'Profit'] : ['Period', 'Sales']}
          data={data.trend.map((t) => (owner ? [t.label, rupees(t.sales), rupees(t.profit)] : [t.label, rupees(t.sales)]))}
          option={options.trend}
        />
        <ChartCard
          className="span-4"
          title="Sales by category"
          hint="Click a slice to filter"
          headings={['Category', 'Sales']}
          data={data.categories.map((c) => [c.name, rupees(c.value)])}
          option={options.categories}
          onSelect={(e) => e.name !== 'Other' && setCategory(category === e.name ? '' : e.name)}
        />
        <ChartCard
          className="span-4"
          title="Best selling products"
          headings={['Product', 'Pieces', 'Sales']}
          data={data.products.map((p) => [p.name, p.units, rupees(p.value)])}
          option={options.products}
        />
        <ChartCard
          className="span-4"
          title="Sales by salesman"
          hint="Click a bar to filter"
          headings={['Salesman', 'Sales']}
          data={data.staff.map((s) => [s.name, rupees(s.value)])}
          option={options.staff}
          onSelect={(e) => {
            const picked = data.staff.find((s) => s.name === e.name);
            if (picked) setStaff(staff?.id === picked.id ? null : picked);
          }}
        />
        <ChartCard
          className="span-4"
          title="How customers paid"
          hint="Money collected on these bills"
          headings={['Method', 'Amount']}
          data={data.payments.map((p) => [p.name, rupees(p.value)])}
          option={options.payments}
        />
        <ChartCard
          className="span-8"
          title="Busiest hours"
          hint="Darker squares mean more bills"
          headings={['Day', 'Hour', 'Bills']}
          data={data.hours.map((h) => [WEEKDAYS[h.dow - 1], `${h.hour}:00`, h.bills])}
          option={options.hours}
        />
        <ChartCard
          className="span-4"
          title="New and returning"
          hint="Customers who bought in this period"
          headings={['Customer', 'Count']}
          data={
            loyalty.new + loyalty.returning
              ? [
                  ['New', loyalty.new],
                  ['Returning', loyalty.returning],
                ]
              : []
          }
          option={options.loyalty}
        />
        <ChartCard
          className="span-8"
          title="Stock value by category"
          hint={`${stockUnits} pieces worth ${shortRupees(stockValue)} at selling price, as of now`}
          headings={['Category', 'Pieces', 'Value']}
          data={data.stock.map((s) => [s.name, s.units, rupees(s.value)])}
          option={options.stock}
          empty="No stock yet"
        />
        <article className="panel span-4 health">
          <h3>Stock health</h3>
          <ul>
            <li className="good">
              <b>{stockHealth.healthy}</b> items well stocked
            </li>
            <li className="warn">
              <b>{stockHealth.low}</b> items running low
            </li>
            <li className="bad">
              <b>{stockHealth.out}</b> items sold out
            </li>
          </ul>
          <h3>Team today</h3>
          <div className="meter" role="img" aria-label={`${attendance.present} of ${attendance.staff} staff present`}>
            <i style={{ width: `${attendance.staff ? (attendance.present / attendance.staff) * 100 : 0}%` }} />
          </div>
          <p>
            {attendance.present} of {attendance.staff} present, {attendance.leave} on leave
          </p>
        </article>
      </div>
    </Page>
  );
}

/** A category keeps its colour while you filter. */
function colouredCategories(rows, hues) {
  return topSlices(rows).map((row) => {
    if (row.name === 'Other') return row;
    if (!hues.has(row.name)) hues.set(row.name, COLORS[hues.size % COLORS.length]);
    return { ...row, color: hues.get(row.name) };
  });
}

function buildOptions(data, category, staffId, hues) {
  const labels = data.trend.map((t) => t.label);
  const series = [{ name: 'Sales', values: data.trend.map((t) => t.sales) }];
  if (data.kpi.profit !== undefined) series.push({ name: 'Gross profit', values: data.trend.map((t) => t.profit) });
  return {
    trend: trend(labels, series),
    categories: donut(colouredCategories(data.categories, hues), { selected: category }),
    products: horizontalBars(data.products),
    staff: horizontalBars(data.staff, { color: COLORS[2], selected: staffId }),
    payments: donut(data.payments.map((p) => ({ ...p, name: p.name.toUpperCase() }))),
    hours: heatmap(data.hours),
    loyalty: donut(
      [
        { name: 'New', value: data.loyalty.new },
        { name: 'Returning', value: data.loyalty.returning },
      ],
      { money: false },
    ),
    stock: columns(
      data.stock.map((s) => s.name),
      [{ name: 'Stock value', values: data.stock.map((s) => s.value), color: COLORS[3] }],
    ),
  };
}
