import { CalendarCheck, ChartColumn, ScanBarcode } from 'lucide-react';
import Showroom from '../../components/three/LazyShowroom.jsx';

const HIGHLIGHTS = [
  [ScanBarcode, 'Scan and bill', 'Read the tag and the bill builds itself.'],
  [ChartColumn, 'See your business', 'Sales, profit and stock on one dashboard.'],
  [CalendarCheck, 'Run your team', 'Attendance and incentives from one staff card.'],
];

export default function Welcome() {
  return (
    <div className="welcome">
      <header>
        <img src="/icon.svg" alt="" />
        <b>Menswear POS</b>
        <a className="button ghost-light" href="#/login">
          Sign in
        </a>
      </header>
      <div className="welcome-hero">
        <div className="welcome-copy">
          <h1>Your menswear shop, billed in seconds.</h1>
          <p>Billing, stock, customers, gifts, staff and offers in one place, on the counter computer or your phone.</p>
          <a className="button gold" href="#/login">
            Open my shop
          </a>
        </div>
        <Showroom />
      </div>
      <ul className="welcome-points">
        {HIGHLIGHTS.map(([Icon, title, text]) => (
          <li key={title}>
            <Icon size={22} aria-hidden="true" />
            <div>
              <b>{title}</b>
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
