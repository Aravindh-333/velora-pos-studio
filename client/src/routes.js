// One list drives the sidebar, the home tiles and the permission check.
import {
  Boxes,
  CalendarCheck,
  FileSpreadsheet,
  Gift,
  House,
  IdCard,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  ScanBarcode,
  Settings as SettingsIcon,
  Shirt,
  Undo2,
  UserRound,
  Users as UsersIcon,
} from 'lucide-react';
import { lazy } from 'react';
import Home from './pages/Home.jsx';
import NewBill from './pages/sell/NewBill.jsx';
import Bills from './pages/sell/Bills.jsx';
import Customers from './pages/sell/Customers.jsx';
import Gifts from './pages/sell/Gifts.jsx';
import Products from './pages/stock/Products.jsx';
import Stock from './pages/stock/Stock.jsx';
import Staff from './pages/team/Staff.jsx';
import Attendance from './pages/team/Attendance.jsx';
import Offers from './pages/grow/Offers.jsx';
import Reports from './pages/money/Reports.jsx';
import Users from './pages/admin/Users.jsx';
import Settings from './pages/admin/Settings.jsx';
import Account from './pages/admin/Account.jsx';

// Screens with charts are loaded only when opened.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Money = lazy(() => import('./pages/money/Money.jsx'));

const everyone = ['owner', 'manager', 'cashier', 'stock'];
const sell = ['owner', 'manager', 'cashier'];
const manage = ['owner', 'manager'];
const stock = ['owner', 'manager', 'stock'];
const owner = ['owner'];

const route = (id, label, Icon, component, roles, blurb) => ({ id, label, Icon, component, roles, blurb });

export const SECTIONS = [
  {
    title: 'Overview',
    routes: [
      route('home', 'Welcome', House, Home, everyone),
      route('dashboard', 'Dashboard', LayoutDashboard, Dashboard, manage, 'Sales, profit and stock at a glance'),
    ],
  },
  {
    title: 'Sell',
    routes: [
      route('new-bill', 'New bill', ScanBarcode, NewBill, sell, 'Scan tags and collect payment'),
      route('bills', 'Bills and returns', Undo2, Bills, sell, 'Find a bill, reprint or return'),
      route('customers', 'Customers', UsersIcon, Customers, sell, 'Points, visits and loyalty cards'),
      route('gifts', 'Gifts', Gift, Gifts, sell, 'Swap points for a free gift'),
    ],
  },
  {
    title: 'Stock',
    routes: [
      route('products', 'Products', Shirt, Products, stock, 'Add items and print tags'),
      route('stock', 'Stock', Boxes, Stock, stock, 'Receive, adjust and write off'),
    ],
  },
  {
    title: 'Team',
    routes: [
      route('staff', 'Staff and incentives', IdCard, Staff, manage, 'ID cards and monthly payouts'),
      route('attendance', 'Attendance', CalendarCheck, Attendance, sell, 'Check in, check out, monthly sheet'),
    ],
  },
  {
    title: 'Business',
    routes: [
      route('offers', 'Offers and WhatsApp', Megaphone, Offers, manage, 'Posters and campaigns'),
      route('reports', 'Reports', FileSpreadsheet, Reports, manage, 'Download CSV or Excel'),
      route('money', 'Profit and loss', IndianRupee, Money, owner, 'Revenue, investment and expenses'),
    ],
  },
  {
    title: 'Manage',
    routes: [
      route('users', 'Users and logins', KeyRound, Users, owner, 'Create and disable logins'),
      route('settings', 'Settings', SettingsIcon, Settings, owner, 'Shop details, points and WhatsApp'),
      route('account', 'My account', UserRound, Account, everyone, 'Password, email and colours'),
    ],
  },
];

export const routesFor = (role) => SECTIONS.flatMap((s) => s.routes).filter((r) => r.roles.includes(role));
