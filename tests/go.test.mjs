import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/go/[code].js';

async function request(path, { method = 'GET', ua = 'Mozilla/5.0 (Macintosh)', headers = {} } = {}) {
  const writes = [], pending = [];
  const response = await onRequest({
    request: new Request(`https://microfilm.browserbox.io${path}`, { method, headers: { 'user-agent': ua, 'cf-ipcountry': 'US', 'cf-ray': 'abc-123', ...headers } }),
    env: { RELEASES: { put: async (...args) => writes.push(args) } },
    waitUntil: promise => pending.push(promise),
  });
  await Promise.all(pending);
  return { response, writes };
}

test('destinations, normalized codes and R2 metadata', async () => {
  for (const [query, suffix] of [['', '#pricing'], ['?to=pricing', '#pricing'], ['?to=other', '#pricing'], ['?to=home', ''], ['?to=install', '#install']]) {
    const { response, writes } = await request(`/go/Campaign.!${query}`);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), `https://microfilm.browserbox.io/?src=campaign${suffix}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match(writes[0][0], /^microfilm-go\/campaign\/\d{4}-\d\d-\d\d\/GET-human-US-abc-123$/);
    assert.equal(writes[0][1], '');
    assert.equal(writes[0][2].customMetadata.ua, 'Mozilla/5.0 (Macintosh)');
  }
});

test('probe signals, bot agents and HEAD are logged', async () => {
  for (const [path, opts] of [['/go/probe?probe=1', {method: 'HEAD'}], ['/go/code', {headers: {'x-dosaygo-probe': '1'}}], ['/go/code?to=pricing/subpath', {}], ['/go/code', {ua: 'curl/8'}]]) {
    const { writes } = await request(path, opts);
    assert.match(writes[0][0], /\/(GET|HEAD)-bot-US-abc-123$/);
  }
});

test('invalid code and methods do not log', async () => {
  for (const [path, opts, status] of [['/go/bad%20code', {}, 404], ['/go/' + 'a'.repeat(81), {}, 404], ['/go/code', {method: 'POST'}, 405]]) {
    const { response, writes } = await request(path, opts);
    assert.equal(response.status, status);
    assert.equal(writes.length, 0);
  }
});
