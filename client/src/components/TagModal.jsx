import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { Modal } from './ui.jsx';

function HangTag({ title, sub, code }) {
  const barcode = useRef(null);
  const [qr, setQr] = useState('');
  useEffect(() => {
    JsBarcode(barcode.current, code, { format: 'CODE128', height: 40, width: 1.5, fontSize: 12, margin: 4 });
    QRCode.toDataURL(code, { margin: 0, width: 120 }).then(setQr);
  }, [code]);
  return (
    <div className="hangtag">
      <b>{title}</b>
      <span>{sub}</span>
      <div>
        <svg ref={barcode} />
        {qr && <img src={qr} alt="QR code" />}
      </div>
    </div>
  );
}

export default function TagModal({ title, sub, code, onClose }) {
  const [copies, setCopies] = useState(1);
  const list = Array.from({ length: Math.min(200, Math.max(1, copies)) });
  return (
    <Modal title="Print tags" onClose={onClose}>
      <HangTag title={title} sub={sub} code={code} />
      {createPortal(
        <div className="print-only tag-sheet">
          {list.map((_, i) => (
            <HangTag key={i} title={title} sub={sub} code={code} />
          ))}
        </div>,
        document.body,
      )}
      <div className="row end">
        <label className="inline">
          Copies
          <input type="number" min="1" max="200" value={copies} onChange={(e) => setCopies(Number(e.target.value))} />
        </label>
        <button className="primary" onClick={() => window.print()}>
          <Printer size={17} /> Print
        </button>
      </div>
    </Modal>
  );
}
