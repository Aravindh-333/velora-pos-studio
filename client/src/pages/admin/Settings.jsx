import { useState } from 'react';
import { put } from '../../lib/api.js';
import { dateTime, fromPaise, toPaise } from '../../lib/format.js';
import { useData } from '../../lib/hooks.js';
import { run } from '../../lib/toast.js';
import { Chips, DataTable, Page } from '../../components/ui.jsx';
import { CHECKS, MONEY_KEYS, NUMBERS, SHOP_FIELDS, WHATSAPP_FIELDS, shrinkImage } from './settingsFields.js';

export default function Settings({ me, refresh }) {
  const { shop } = me;
  const [tab, setTab] = useState('shop');
  const [info, setInfo] = useState({
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    gstin: shop.gstin,
    footer: shop.footer,
    logo: shop.logo,
    waToken: '',
  });
  const [settings, setSettings] = useState(() => ({
    ...shop.settings,
    ...Object.fromEntries(MONEY_KEYS.map((k) => [k, fromPaise(shop.settings[k])])),
  }));
  const [logs] = useData('/audit');

  const save = async (event) => {
    event.preventDefault();
    const numbers = Object.fromEntries(NUMBERS.map(([k]) => [k, MONEY_KEYS.includes(k) ? toPaise(settings[k]) : Number(settings[k])]));
    if (await run(() => put('/settings', { ...info, settings: { ...settings, ...numbers } }), 'Settings saved')) refresh();
  };
  const field = (values, setValues, key, label, type = 'text') => (
    <label key={key}>
      {label}
      <input
        type={type}
        step={type === 'number' ? 'any' : undefined}
        value={values[key] ?? ''}
        onChange={(e) => setValues({ ...values, [key]: e.target.value })}
      />
    </label>
  );
  const chooseLogo = (event) => {
    const file = event.target.files[0];
    if (file) run(async () => setInfo({ ...info, logo: await shrinkImage(file) }));
  };

  return (
    <Page title="Settings">
      <Chips
        label="Section"
        value={tab}
        onChange={setTab}
        options={[
          ['shop', 'Shop and receipt'],
          ['points', 'Points and discounts'],
          ['whatsapp', 'WhatsApp'],
          ['audit', 'Audit log'],
        ]}
      />
      {tab === 'audit' ? (
        <DataTable
          rows={logs}
          columns={[
            { label: 'When', render: (r) => dateTime(r.at) },
            { label: 'User', key: 'user' },
            { label: 'Action', key: 'action' },
            { label: 'On', key: 'entity' },
            { label: 'Details', render: (r) => <small className="wrap">{JSON.stringify(r.details)}</small> },
          ]}
        />
      ) : (
        <form onSubmit={save}>
          {tab === 'shop' && (
            <div className="panel form-grid">
              {SHOP_FIELDS.map(([key, label]) => field(info, setInfo, key, label))}
              <label>
                Logo
                <input type="file" accept="image/png,image/jpeg" onChange={chooseLogo} />
              </label>
              {info.logo && (
                <div className="row">
                  <img className="logo-preview" src={info.logo} alt="Shop logo" />
                  <button type="button" onClick={() => setInfo({ ...info, logo: null })}>
                    Remove logo
                  </button>
                </div>
              )}
            </div>
          )}
          {tab === 'points' && (
            <>
              <div className="panel form-grid">{NUMBERS.map(([key, label]) => field(settings, setSettings, key, label, 'number'))}</div>
              <div className="panel">
                {CHECKS.map(([key, label]) => (
                  <label key={key} className="check">
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
                    />{' '}
                    {label}
                  </label>
                ))}
              </div>
            </>
          )}
          {tab === 'whatsapp' && (
            <div className="panel form-grid">
              {WHATSAPP_FIELDS.map(([key, label]) => field(settings, setSettings, key, label))}
              {field(info, setInfo, 'waToken', shop.waConnected ? 'Access token (saved, type to replace)' : 'Access token', 'password')}
            </div>
          )}
          <button className="primary big">Save settings</button>
        </form>
      )}
    </Page>
  );
}
