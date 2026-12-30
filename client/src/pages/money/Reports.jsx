import { useState } from 'react';
import {
  Boxes,
  CalendarCheck,
  CalendarDays,
  CreditCard,
  Download,
  FileSpreadsheet,
  IdCard,
  Percent,
  ReceiptText,
  Shirt,
  UserRound,
  Users,
  BookOpen,
} from 'lucide-react';
import { isoDate, daysAgo } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { Chips, DataTable, Page } from '../../components/ui.jsx';

const TYPES = [
  ['daily', 'Daily sales', CalendarDays],
  ['stockbook', 'Daily stock book', BookOpen],
  ['bills', 'All bills', ReceiptText],
  ['products', 'Products sold', Shirt],
  ['inventory', 'Inventory', Boxes],
  ['customers', 'Customers', Users],
  ['loyalty', 'Loyalty points', UserRound],
  ['salesmen', 'Salesmen', IdCard],
  ['attendance', 'Attendance', CalendarCheck],
  ['cashiers', 'Cashiers', UserRound],
  ['payments', 'Payment split', CreditCard],
  ['tax', 'GST summary', Percent],
];

export default function Reports() {
  const [type, setType] = useState('daily');
  const [from, setFrom] = useState(isoDate().slice(0, 8) + '01');
  const [to, setTo] = useState(isoDate());
  const query = `from=${from}&to=${to}`;
  const [rows] = useData(`/reports/${type}?${query}`);
  const columns = rows[0]
    ? Object.keys(rows[0]).map((key) => ({ label: key, key, num: typeof rows[0][key] === 'number' }))
    : [{ label: 'Result' }];
  const quick = (start) => () => {
    setFrom(start);
    setTo(isoDate());
  };

  return (
    <Page
      title="Reports"
      actions={
        <>
          <a className="button" href={`/api/reports/${type}?${query}&format=csv`} download>
            <Download size={16} /> CSV
          </a>
          <a className="button primary" href={`/api/reports/${type}?${query}&format=xlsx`} download>
            <FileSpreadsheet size={16} /> Excel
          </a>
        </>
      }
    >
      <div className="report-types">
        {TYPES.map(([id, label, Icon]) => (
          <button key={id} className={type === id ? 'on' : ''} aria-pressed={type === id} onClick={() => setType(id)}>
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
      <div className="panel slicers">
        <Chips
          label="Quick dates"
          value=""
          onChange={(days) => quick(daysAgo(Number(days)))()}
          options={[
            ['0', 'Today'],
            ['6', '7 days'],
            ['29', '30 days'],
            ['364', '12 months'],
          ]}
        />
        <label className="inline">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="inline">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <DataTable key={type} rows={rows} columns={columns} empty="No data for these dates" />
    </Page>
  );
}
