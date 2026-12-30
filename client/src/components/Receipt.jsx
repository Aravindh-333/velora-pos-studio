import { createPortal } from 'react-dom';
import { MessageCircle, Printer } from 'lucide-react';
import { rupees, dateTime } from '../lib/format.js';
import { Modal } from './ui.jsx';

function Receipt({ shop, bill }) {
  const summary = [
    ['Gross', bill.gross],
    ['Discount', -bill.discount],
    [bill.inclusive ? 'GST included (CGST+SGST)' : 'GST (CGST+SGST)', bill.tax],
    ['Round off', bill.round_off],
  ];
  return (
    <div className="receipt">
      {shop.logo && <img src={shop.logo} alt="" />}
      <h2>{shop.name}</h2>
      <p>
        {shop.address}
        {shop.phone && (
          <>
            <br />
            Ph: {shop.phone}
          </>
        )}
        {shop.gstin && (
          <>
            <br />
            GSTIN: {shop.gstin}
          </>
        )}
      </p>
      <hr />
      <p className="left">
        {bill.invoice_no}
        <br />
        {dateTime(bill.at)}
        <br />
        Customer: {bill.customer || 'Walk-in'}
        <br />
        Salesman: {bill.salesman || 'None'}
        <br />
        Cashier: {bill.cashier}
      </p>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.name} {item.size} {item.color}
                <small> GST {item.tax_rate}%</small>
              </td>
              <td>{item.qty}</td>
              <td>{(item.price / 100).toFixed(2)}</td>
              <td>{(item.total / 100).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      {summary.map(([label, value]) => (
        <div key={label} className="line">
          <span>{label}</span>
          <span>{rupees(value)}</span>
        </div>
      ))}
      <div className="line grand">
        <span>TOTAL</span>
        <span>{rupees(bill.total)}</span>
      </div>
      {bill.payments.map((p, i) => (
        <div key={i} className="line">
          <span>Paid by {p.method.toUpperCase()}</span>
          <span>{rupees(p.amount)}</span>
        </div>
      ))}
      {bill.refunded > 0 && (
        <div className="line">
          <span>Refunded</span>
          <span>{rupees(bill.refunded)}</span>
        </div>
      )}
      {bill.customer && (
        <p>
          Points earned: {bill.points}
          <br />
          Points balance: {bill.customer_points}
        </p>
      )}
      <p>{shop.footer}</p>
    </div>
  );
}

export default function ReceiptModal({ shop, bill, onClose }) {
  const message = `${shop.name}\nBill ${bill.invoice_no}\nTotal ${rupees(bill.total)}\nPoints balance ${bill.customer_points}\n${shop.footer}`;
  const whatsapp =
    bill.customer_phone && `https://wa.me/${shop.settings.countryCode}${bill.customer_phone}?text=${encodeURIComponent(message)}`;
  return (
    <Modal title={`Bill ${bill.invoice_no}`} onClose={onClose}>
      <Receipt shop={shop} bill={bill} />
      {createPortal(
        <div className="print-only">
          <Receipt shop={shop} bill={bill} />
        </div>,
        document.body,
      )}
      <div className="row end">
        <button className="primary" onClick={() => window.print()}>
          <Printer size={17} /> Print
        </button>
        {whatsapp && (
          <a className="button" href={whatsapp} target="_blank" rel="noreferrer">
            <MessageCircle size={17} /> Send on WhatsApp
          </a>
        )}
        <button onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
