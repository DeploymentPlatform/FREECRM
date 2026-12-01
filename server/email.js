import nodemailer from 'nodemailer';
import { getDb, nowIso } from './db.js';

let transport = null;

function getTransport() {
  if (!process.env.SMTP_URL) return null;
  if (!transport) transport = nodemailer.createTransport(process.env.SMTP_URL);
  return transport;
}

/**
 * Every email goes into the outbox table first, so admins can always see what
 * was sent. If SMTP is not set up the email stays in the outbox as "not_sent".
 */
export function queueEmail({ to, subject, body, recordId = null }) {
  const db = getDb();
  const info = db
    .prepare('INSERT INTO outbox(to_address, subject, body, record_id) VALUES(?, ?, ?, ?)')
    .run(to, subject, body, recordId);
  const id = Number(info.lastInsertRowid);
  const t = getTransport();
  if (!t) {
    db.prepare("UPDATE outbox SET status = 'not_sent', error = ? WHERE id = ?")
      .run('Email is not set up. Add SMTP_URL to your environment to send emails.', id);
    return id;
  }
  t.sendMail({ from: process.env.SMTP_FROM || 'Sahaya CRM <no-reply@localhost>', to, subject, text: body })
    .then(() => db.prepare("UPDATE outbox SET status = 'sent', sent_at = ? WHERE id = ?").run(nowIso(), id))
    .catch((e) => db.prepare("UPDATE outbox SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 500), id));
  return id;
}
