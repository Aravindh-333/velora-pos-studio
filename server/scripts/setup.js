// Creates tables, the restricted database user, your vendor login and the first shop.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import pg from 'pg';
import { ROOT, required } from '../src/env.js';

export async function migrate(adminUrl, appUrl) {
  const u = new URL(appUrl);
  const role = decodeURIComponent(u.username),
    password = decodeURIComponent(u.password);
  if (!/^[a-z_][a-z0-9_]*$/.test(role)) throw new Error('Database user name must be lowercase letters/underscore');
  if (role === new URL(adminUrl).username) throw new Error('DATABASE_URL and ADMIN_DATABASE_URL must use different database users');
  const c = new pg.Client({ connectionString: adminUrl });
  await c.connect();
  try {
    const exists = (await c.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount;
    await c.query(`${exists ? 'ALTER' : 'CREATE'} ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD ${c.escapeLiteral(password)}`);
    await c.query(fs.readFileSync(path.join(ROOT, 'server/src/schema.sql'), 'utf8'));
    await c.query(`GRANT USAGE ON SCHEMA public TO ${role}; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ${role};
      GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role};
      REVOKE UPDATE,DELETE ON audit_logs, security_events FROM ${role};`);
  } finally {
    await c.end();
  }
}

async function main() {
  await migrate(required('ADMIN_DATABASE_URL'), required('DATABASE_URL'));
  console.log('Database ready.');
  const { db, tx, pool } = await import('../src/db.js');
  const sec = await import('../src/security.js');
  const { createShop } = await import('../src/routes/vendor.js');
  const rl = readline.createInterface({ input: process.stdin });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (label) => {
    process.stdout.write(label + ': ');
    return ((await lines.next()).value || '').trim();
  };
  if (!(await db.one('SELECT 1 FROM vendor_users'))) {
    console.log('\nCreate YOUR vendor login (software owner). Passwords show while typing, so do this in private.');
    const login = (await ask('Vendor login ID')).toLowerCase(),
      pass = await ask('Vendor password (8+ letters and numbers)');
    if (!login) throw new Error('Login ID is required');
    sec.strongPassword(pass);
    const secret = sec.newTotpSecret();
    await db('INSERT INTO vendor_users(login_id,password_hash,totp_secret) VALUES($1,$2,$3)', [
      login,
      await sec.hashPassword(pass),
      secret,
    ]);
    console.log(
      `\nAdd this key to Google Authenticator ("Enter a setup key", time based): ${secret}\nWrite it down safely. It is shown only once.`,
    );
  }
  if (!(await db.one('SELECT 1 FROM shops'))) {
    console.log('\nCreate your first shop and its owner login.');
    const data = {
      code: await ask('Shop code (e.g. MYSHOP)'),
      name: await ask('Shop name'),
      ownerName: await ask('Owner full name'),
      ownerLogin: await ask('Owner login ID'),
      ownerPassword: await ask('Owner temporary password'),
      ownerEmail: await ask('Owner email for OTP (Enter to skip)'),
    };
    await tx(null, (q) => createShop(q, data));
    console.log('Shop created.');
  }
  rl.close();
  await pool.end();
}
if (process.argv[1]?.endsWith('setup.js'))
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
