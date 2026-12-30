// Staff attendance: scan the staff barcode to check in and out, or let a manager mark the day.
import { Router } from 'express';
import { route, ROLES, str, int, found } from '../util.js';
import { fail } from '../security.js';

export const attendance = Router();
const TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
const STATUSES = ['present', 'half', 'leave', 'absent'];

attendance.get(
  '/attendance',
  route(ROLES.sell, async ({ q, req }) => {
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month)
      ? req.query.month
      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
    return {
      month,
      staff: await q('SELECT id, code, name, designation FROM salesmen WHERE active ORDER BY code'),
      records: await q(
        `SELECT salesman_id, day, status, check_in, check_out, note FROM attendance
      WHERE to_char(day,'YYYY-MM')=$1 ORDER BY day`,
        [month],
      ),
    };
  }),
);

attendance.post(
  '/attendance/punch',
  route(ROLES.sell, async ({ q, body, shop, audit }) => {
    const code = str(body.code, 'Staff code', { max: 20 }).toUpperCase();
    const staff = found(await q.one('SELECT id, name FROM salesmen WHERE active AND upper(code)=$1 FOR UPDATE', [code]), 'Staff member');
    const today = await q.one(`SELECT * FROM attendance WHERE salesman_id=$1 AND day=${TODAY}`, [staff.id]);
    let action = 'in';
    if (!today) {
      await q(`INSERT INTO attendance(shop_id,salesman_id,day,status,check_in) VALUES($1,$2,${TODAY},'present',now())`, [
        shop.id,
        staff.id,
      ]);
    } else if (!today.check_in) {
      await q(`UPDATE attendance SET status='present', check_in=now() WHERE id=$1`, [today.id]);
    } else if (!today.check_out) {
      // A second scan within two minutes is almost always an accident.
      if (Date.now() - new Date(today.check_in) < 120e3) fail(`${staff.name} has just checked in`, 409);
      await q('UPDATE attendance SET check_out=now() WHERE id=$1', [today.id]);
      action = 'out';
    } else {
      fail(`${staff.name} has already checked out today`, 409);
    }
    await audit(`check_${action}`, 'attendance', { code });
    return { name: staff.name, action };
  }),
);

attendance.put(
  '/attendance',
  route(ROLES.manage, async ({ q, body, shop, audit }) => {
    const staffId = int(body.staffId, 'Staff member');
    found(await q.one('SELECT id FROM salesmen WHERE id=$1', [staffId]), 'Staff member');
    const day = /^\d{4}-\d{2}-\d{2}$/.test(body.day) && !Number.isNaN(Date.parse(body.day)) ? body.day : fail('Choose a date');
    if (day > new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) && body.status !== 'leave')
      fail('Only leave can be marked for a future date');
    const status = STATUSES.includes(body.status) ? body.status : fail('Choose a status');
    const time = (value) => (/^\d{2}:\d{2}$/.test(value || '') ? `${day} ${value}:00+05:30` : null);
    const worked = status === 'present' || status === 'half';
    const checkIn = worked ? time(body.checkIn) : null;
    const checkOut = worked ? time(body.checkOut) : null;
    if (checkIn && checkOut && checkOut <= checkIn) fail('Check-out must be after check-in');
    await q(
      `INSERT INTO attendance(shop_id,salesman_id,day,status,check_in,check_out,note) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (salesman_id,day) DO UPDATE SET status=$4, check_in=$5, check_out=$6, note=$7`,
      [shop.id, staffId, day, status, checkIn, checkOut, str(body.note, 'Note', { optional: true, max: 200 })],
    );
    await audit('mark', 'attendance', { staffId, day, status });
  }),
);
