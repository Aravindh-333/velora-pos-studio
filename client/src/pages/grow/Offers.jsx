import { useEffect, useRef, useState } from 'react';
import { Download, MessageCircle, RefreshCw, Megaphone } from 'lucide-react';
import { post } from '../../lib/api.js';
import { dateTime } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { run, toast } from '../../lib/toast.js';
import { Badge, Chips, DataTable, Page } from '../../components/ui.jsx';
import { POSTER_THEMES, drawPoster } from './poster.js';

const POSTER_FIELDS = [
  ['headline', 'Headline'],
  ['offer', 'Big offer text'],
  ['product', 'What is on offer'],
  ['validity', 'Valid dates or time'],
  ['shop', 'Shop name'],
  ['address', 'Address'],
  ['phone', 'Phone'],
];

export default function Offers({ me }) {
  const { shop } = me;
  const [poster, setPoster] = useState({
    theme: 'Pongal',
    headline: 'Pongal Sale',
    offer: '20% OFF',
    product: 'On all shirts and trousers',
    validity: 'Offer valid till 17 January',
    shop: shop.name,
    address: shop.address,
    phone: shop.phone,
  });
  const [campaign, setCampaign] = useState({
    name: 'Pongal offer',
    audience: 'all',
    days: 60,
    message: `Hi {name}, Pongal Sale at ${shop.name}! 20% off till 17 January. Reply STOP to opt out.`,
    attach: true,
  });
  const canvas = useRef(null);
  const [logs, reload] = useData('/messages');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const paint = (logo) => !cancelled && canvas.current && drawPoster(canvas.current, poster, logo);
    document.fonts.ready.then(() => {
      if (!shop.logo) return paint();
      const image = new Image();
      image.onload = () => paint(image);
      image.src = shop.logo;
    });
    return () => {
      cancelled = true;
    };
  }, [poster, shop.logo]);

  const download = () => {
    const link = document.createElement('a');
    link.download = `${poster.headline}.png`;
    link.href = canvas.current.toDataURL('image/png');
    link.click();
  };
  const send = async (event) => {
    event.preventDefault();
    setBusy(true);
    await run(async () => {
      const result = await post('/campaigns', {
        ...campaign,
        days: Number(campaign.days),
        poster: campaign.attach ? canvas.current.toDataURL('image/jpeg', 0.85) : null,
      });
      toast(result.connected ? `Sending to ${result.count} customers` : `${result.count} messages ready. Open each one in the log below.`);
      setTimeout(reload, 800);
    });
    setBusy(false);
  };
  const setC = (key) => (e) => setCampaign({ ...campaign, [key]: e.target.value });

  return (
    <Page
      title="Offers and WhatsApp"
      subtitle={shop.waConnected ? 'WhatsApp Cloud API connected' : 'WhatsApp API not connected, so messages open one by one in WhatsApp'}
    >
      <div className="split">
        <div className="panel">
          <h3>Make a poster</h3>
          <Chips
            label="Theme"
            value={poster.theme}
            onChange={(theme) => setPoster({ ...poster, theme, headline: `${theme} Sale` })}
            options={Object.keys(POSTER_THEMES).map((t) => [t, t])}
          />
          <div className="form-grid">
            {POSTER_FIELDS.map(([key, label]) => (
              <label key={key}>
                {label}
                <input value={poster[key]} onChange={(e) => setPoster({ ...poster, [key]: e.target.value })} />
              </label>
            ))}
          </div>
          <button className="primary" onClick={download}>
            <Download size={17} /> Download poster
          </button>
        </div>
        <canvas ref={canvas} width="1080" height="1350" className="poster" aria-label="Poster preview" />
      </div>

      <form className="panel form-grid" onSubmit={send}>
        <h3 className="full">Send a campaign</h3>
        <label>
          Campaign name
          <input required value={campaign.name} onChange={setC('name')} />
        </label>
        <label>
          Send to
          <select value={campaign.audience} onChange={setC('audience')}>
            <option value="all">All who agreed to WhatsApp</option>
            <option value="recent">Bought in the last N days</option>
            <option value="inactive">Not bought in the last N days</option>
            <option value="gift">Enough points for a gift</option>
          </select>
        </label>
        {['recent', 'inactive'].includes(campaign.audience) && (
          <label>
            Number of days
            <input type="number" min="1" value={campaign.days} onChange={setC('days')} />
          </label>
        )}
        <label className="full">
          Message ({'{name}'} becomes the customer name)
          <textarea required rows="3" maxLength="900" value={campaign.message} onChange={setC('message')} />
        </label>
        <label className="check">
          <input type="checkbox" checked={campaign.attach} onChange={(e) => setCampaign({ ...campaign, attach: e.target.checked })} />{' '}
          Attach the poster (API sending only)
        </label>
        <button className="primary" disabled={busy}>
          <Megaphone size={17} /> {busy ? 'Preparing…' : 'Prepare and send'}
        </button>
      </form>

      <div className="row between">
        <h2>Message log</h2>
        <button onClick={reload}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      <DataTable
        rows={logs}
        columns={[
          { label: 'When', render: (r) => dateTime(r.at) },
          { label: 'Type', key: 'kind' },
          { label: 'Campaign', key: 'campaign' },
          { label: 'Customer', key: 'name' },
          { label: 'Mobile', key: 'phone' },
          {
            label: 'Status',
            render: (r) => (
              <Badge tone={r.status === 'failed' ? 'bad' : 'good'}>
                {r.status}
                {r.error ? `: ${r.error}` : ''}
              </Badge>
            ),
          },
          {
            label: '',
            render: (r) =>
              r.status === 'manual' && (
                <a
                  className="button"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/${shop.settings.countryCode}${r.phone}?text=${encodeURIComponent(r.body)}`}
                  onClick={() => {
                    run(() => post(`/messages/${r.id}/sent`));
                    setTimeout(reload, 500);
                  }}
                >
                  <MessageCircle size={16} /> Open WhatsApp
                </a>
              ),
          },
        ]}
      />
    </Page>
  );
}
