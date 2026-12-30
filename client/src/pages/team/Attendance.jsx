import { useState } from 'react';
import { CalendarCheck, Camera, Download, LogIn, UserRound, Clock } from 'lucide-react';
import { post } from '../../lib/api.js';
import { clock, isoDate } from '../../lib/format.js';
import { useData, useScanner } from '../../lib/hooks.js';
import { run, toast } from '../../lib/toast.js';
import { Avatar, Badge, Page, Stat } from '../../components/ui.jsx';
import CameraScanner from '../../components/CameraScanner.jsx';
import MarkModal from './MarkModal.jsx';

const LETTERS = { present: 'P', half: 'H', leave: 'L', absent: 'A' };
const NAMES = { present: 'Present', half: 'Half day', leave: 'Leave', absent: 'Absent' };

export default function Attendance({ me }) {
  const [month, setMonth] = useState(isoDate().slice(0, 7));
  const [data, reload] = useData('/attendance?month=' + month, { staff: [], records: [] });
  const [code, setCode] = useState('');
  const [camera, setCamera] = useState(false);
  const [marking, setMarking] = useState(null);
  const manage = ['owner', 'manager'].includes(me.user.role);

  const today = isoDate();
  const [year, monthNumber] = month.split('-').map(Number);
  const days = Array.from({ length: new Date(year, monthNumber, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const records = new Map(data.records.map((r) => [`${r.salesman_id}|${r.day}`, r]));
  const todays = data.records.filter((r) => r.day === today);

  const punch = async (value) => {
    const staffCode = value.trim();
    if (!staffCode) return;
    setCode('');
    const result = await run(() => post('/attendance/punch', { code: staffCode }));
    if (result) {
      toast(`${result.name} checked ${result.action}`);
      reload();
    }
  };
  useScanner(punch);

  return (
    <Page
      title="Attendance"
      subtitle="Scan a staff card once to check in and again to check out"
      actions={
        <>
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
          {manage && (
            <a className="button" href={`/api/reports/attendance?from=${days[0]}&to=${days.at(-1)}&format=xlsx`} download>
              <Download size={16} /> Excel
            </a>
          )}
        </>
      }
    >
      <form
        className="scanbar"
        onSubmit={(e) => {
          e.preventDefault();
          punch(code);
        }}
      >
        <CalendarCheck size={26} aria-hidden="true" />
        <input
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Scan staff card or type code, for example SM001"
          aria-label="Staff code"
        />
        <button className="gold">
          <LogIn size={17} /> Check in or out
        </button>
        <button type="button" onClick={() => setCamera(true)}>
          <Camera size={17} /> Camera
        </button>
      </form>

      {month === today.slice(0, 7) && (
        <>
          <div className="stats">
            <Stat label="Staff" value={data.staff.length} icon={UserRound} />
            <Stat
              label="Present today"
              value={todays.filter((r) => r.status === 'present' || r.status === 'half').length}
              icon={LogIn}
              tone="green"
            />
            <Stat label="Not marked yet" value={Math.max(0, data.staff.length - todays.length)} icon={Clock} tone="gold" />
          </div>
          <div className="cards compact">
            {data.staff.map((person) => {
              const record = records.get(`${person.id}|${today}`);
              return (
                <div key={person.id} className={`panel presence ${record?.status || 'none'}`}>
                  <Avatar name={person.name} />
                  <div>
                    <b>{person.name}</b>
                    <small>
                      {record?.check_in ? `In ${clock(record.check_in)}` : record ? NAMES[record.status] : 'Not marked'}
                      {record?.check_out ? `, out ${clock(record.check_out)}` : ''}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <h2>Monthly sheet</h2>
      <div className="panel table-scroll">
        <table className="sheet">
          <thead>
            <tr>
              <th>Name</th>
              {days.map((d) => (
                <th key={d}>{Number(d.slice(8))}</th>
              ))}
              <th>Days</th>
            </tr>
          </thead>
          <tbody>
            {data.staff.map((person) => {
              let worked = 0;
              const cells = days.map((day) => {
                const record = records.get(`${person.id}|${day}`);
                if (record?.status === 'present') worked += 1;
                if (record?.status === 'half') worked += 0.5;
                const label = `${person.name}, ${day}: ${record ? NAMES[record.status] : 'not marked'}`;
                return (
                  <td key={day}>
                    <button
                      className={`mark ${record?.status || ''}`}
                      disabled={!manage}
                      aria-label={label}
                      title={label}
                      onClick={() => setMarking({ person, day, record })}
                    >
                      {record ? LETTERS[record.status] : ''}
                    </button>
                  </td>
                );
              });
              return (
                <tr key={person.id}>
                  <th scope="row">{person.name}</th>
                  {cells}
                  <td>
                    <b>{worked}</b>
                  </td>
                </tr>
              );
            })}
            {!data.staff.length && (
              <tr>
                <td colSpan={days.length + 2} className="empty">
                  Add people in Staff and incentives first
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="row">
        {Object.entries(NAMES).map(([id, name]) => (
          <Badge key={id} tone={`mark-${id}`}>
            {LETTERS[id]} {name}
          </Badge>
        ))}
      </div>

      {camera && <CameraScanner onScan={punch} onClose={() => setCamera(false)} />}
      {marking && <MarkModal {...marking} onClose={() => setMarking(null)} onSaved={reload} />}
    </Page>
  );
}
