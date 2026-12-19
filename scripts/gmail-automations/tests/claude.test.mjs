import test from 'node:test';
import assert from 'node:assert/strict';
import { extractJson } from '../lib/claude.mjs';
import { docketSchema, isDocketResponse } from '../lib/docket-extraction.mjs';

test('retries once when Anthropic returns an empty text response', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify(calls === 1
      ? { content: [], stop_reason: 'end_turn' }
      : { content: [{ type: 'text', text: '{"ok":true}' }], stop_reason: 'end_turn' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const result = await extractJson({ apiKey: 'test', system: 'test', prompt: 'test' });
    assert.deepEqual(result, { ok: true });
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('reports stop reason and content types after two non-JSON responses', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    content: [{ type: 'text', text: '' }],
    stop_reason: 'end_turn',
  }), { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    await assert.rejects(
      extractJson({ apiKey: 'test', system: 'test', prompt: 'test' }),
      /after 2 attempts.*stop_reason=end_turn.*content_types=text/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});


const options = { apiKey: 'test', system: 'test', prompt: 'test', schema: docketSchema, validate: isDocketResponse };
const answer = (text, stop_reason = 'end_turn') => Response.json({ content: [{ type: 'text', text }], stop_reason });

test('retries malformed arrays and invalid carton fields before accepting a valid response', async (t) => {
  const carton = { size: '8', qty: 10, small: false };
  const docket = { unreadable: false, po: '0070054294', sku: 'ABC', cartons: [carton],
    written_total: 10, written_boxes: 1, written_small_boxes: null };
  const valid = { dockets: [docket] };
  const replies = ['{"dockets":[{} {}]}', JSON.stringify(valid).replace('"small":false', '"small":"false"'), JSON.stringify(valid)];
  t.mock.method(globalThis, 'fetch', async () => answer(replies.shift()));
  assert.deepEqual(await extractJson(options), valid);
  assert.equal(replies.length, 0);
  assert.ok(isDocketResponse({ dockets: [{ unreadable: true, problem: 'blurred' }] }));
});

test('rejects partial output and stops after three attempts', async (t) => {
  const limits = [];
  t.mock.method(globalThis, 'fetch', async (_, request) => {
    const body = JSON.parse(request.body);
    assert.deepEqual(body.output_config.format, { type: 'json_schema', schema: docketSchema });
    limits.push(body.max_tokens);
    return answer('{"dockets":[]}', 'max_tokens');
  });
  await assert.rejects(extractJson({ ...options, maxTokens: 4096 }), /after 3 attempts: truncated JSON/);
  assert.deepEqual(limits, [4096, 8192, 16384]);
});
