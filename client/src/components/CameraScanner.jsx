import { useEffect, useRef } from 'react';
import { Modal } from './ui.jsx';
import { toast } from '../lib/toast.js';

export default function CameraScanner({ onScan, onClose }) {
  const video = useRef(null);
  const handler = useRef(onScan);
  handler.current = onScan;

  useEffect(() => {
    let controls;
    let stopped = false;
    let last = { text: '', at: 0 };
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        const started = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (result) => {
          if (!result) return;
          const text = result.getText();
          if (text === last.text && Date.now() - last.at < 2500) return;
          last = { text, at: Date.now() };
          navigator.vibrate?.(60);
          handler.current(text);
        });
        if (stopped) started.stop();
        else controls = started;
      } catch {
        toast('Camera not available. Allow camera access, and use HTTPS.', 'bad');
      }
    })();
    return () => {
      stopped = true;
      controls?.stop();
    };
  }, []);

  return (
    <Modal title="Scan with camera" onClose={onClose}>
      <video ref={video} className="camera" muted playsInline />
    </Modal>
  );
}
