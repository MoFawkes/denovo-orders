import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHannahConfirmation as parse } from '../lib/plt-booking.mjs';

const row = 'Denovo Sourcing Dresses 13/12/2026 denovogb@gmail.com JACKS N REBUY 16 400 Y\r\n70086047 CNK5858 Y CNK5858/78/72 Thu 17-Dec-26 11:00 HBUK21712-65';
const mail = {
  from: 'Hannah Brittain <hannah.brittain@debenhamsgroup.com>',
  subject: 'PLT Booking confirmation',
  body: 'Hi,\r\n*Please note that the confirmed date is highlighted in orange*\r\n' + row + '\r\n*Please ensure to stick to confirmed delivery time slots, any deliveries over an hour late',
};

test('uses the confirmed appointment and groups styles', () => {
  const body = mail.body.replace(row, row + '\n' + row.replaceAll('CNK5858', 'CNK5878'));
  assert.deepEqual(parse({ ...mail, body }), { genuine: true, bookings: [{
    po: '0070086047', styles: ['CNK5858', 'CNK5878'], confirmed_date: '2026-12-17',
    confirmed_time: '11:00', reference: 'HBUK21712-65',
  }] });
});

test('leaves replies, other senders and incomplete or invalid tables to classification', () => {
  assert.equal(parse({ ...mail, subject: 'Re: ' + mail.subject }), null);
  assert.equal(parse({ ...mail, from: 'Hannah <other@example.com>' }), null);
  for (const field of ['HBUK21712-65', '11:00', 'Thu', '17-Dec-26']) {
    assert.equal(parse({ ...mail, body: mail.body.replace(field, 'invalid') }), null);
  }
});
