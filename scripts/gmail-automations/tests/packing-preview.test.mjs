import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finalisePortalHandoff } from '../draft-packing-list.mjs';
import { callPackingListDb } from '../lib/automation-db.mjs';

const payload = {
  po: '0070000001',
  groups: [{ colour: 'Black', sku: 'ABC', cartons: [{ size: '8', qty: 10 }] }],
};
const csvText = 'productCode,productName,PONumber,orderQty\nABC/8,Dress - UK 8,70000001,10\n';

function preview(t) {
  const original = process.env;
  process.env = { ...original, DRY_RUN: '1' };
  t.after(() => { process.env = original; });
}

test('dry run rejects all packing-list writes before fetch and preserves the read action', async (t) => {
  preview(t);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    calls.push(JSON.parse(options.body).action);
    return Response.json({ orders: [] });
  });
  for (const action of ['complete', 'complete-portal-csv', 'invoice-allocate', 'buyer-reference-save',
    'checkpoint-complete', 'checkpoint-fail', 'portal-submission-claim', 'portal-submission-transition', 'unknown']) {
    await assert.rejects(callPackingListDb(action), /Dry run blocked/);
  }
  await callPackingListDb('orders-for-po', { action: 'complete', po: payload.po });
  assert.deepEqual(calls, ['orders-for-po']);
});

test('preview validates stored CSV without allocating an invoice, completing orders or writing a manifest', async (t) => {
  preview(t);
  delete process.env.INVOICE_START;
  const dir = await mkdtemp(join(tmpdir(), 'packing-preview-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  process.env.PORTAL_HANDOFF_DIR = dir;
  const calls = [];
  const ctx = { database: async (action) => {
    calls.push(action);
    return { found: true, csvText };
  } };
  t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected network call'));
  const result = await finalisePortalHandoff(ctx, { id: 'thread' }, { messages: [] }, payload);
  assert.deepEqual(result, { outcome: 'preview' });
  assert.deepEqual(calls, ['buyer-reference-get']);
  assert.deepEqual(await readdir(dir), []);
});

test('preview of an attached CSV ignores invoice overrides and never saves the reference', async (t) => {
  preview(t);
  process.env.INVOICE_START = '256';
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(String(url));
    return Response.json({ data: Buffer.from(csvText).toString('base64') });
  });
  const ctx = { database: async (action) => assert.fail('unexpected DB call: ' + action) };
  const full = { messages: [{ id: 'm', payload: { filename: 'buyer.csv', body: { attachmentId: 'a' } } }] };
  for (const invoice of [null, '999']) {
    const result = await finalisePortalHandoff(ctx, { id: 'thread' }, full, payload, invoice);
    assert.deepEqual(result, { outcome: 'preview' });
  }
  assert.equal(requests.length, 2);
  for (const url of requests) assert.match(url, /messages\/m\/attachments\/a$/);
});
