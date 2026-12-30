// Sends one-time codes by email. Any SMTP provider works (Gmail app password, Zoho, Brevo, etc).
import nodemailer from 'nodemailer';

export const mailReady = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
export const canSendCodes = () => mailReady() || process.env.NODE_ENV !== 'production';

let transport;
export async function sendCode({ to, code, purpose, shopName }) {
  const action = purpose === 'reset' ? 'reset your password' : 'sign in';
  // Without SMTP, only a developer computer prints the code. A live server never logs codes.
  if (!mailReady()) {
    if (process.env.NODE_ENV !== 'production') console.log(`[dev email] to ${to}: code ${code} to ${action}`);
    return;
  }
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    requireTLS: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: `${code} is your code to ${action}`,
    text: `${shopName}\n\nYour code to ${action} is ${code}.\nIt works once and expires in 10 minutes.\n\nIf you did not ask for this, ignore this email and tell the shop owner.`,
  });
}
