import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createStore } from '../api/_lib/portalStore.js';

const env = { PORTAL_DATA_KEY: randomBytes(32).toString('hex'), BLOB_READ_WRITE_TOKEN: 'mock-only' };
const auth = 'auth-' + 'a'.repeat(64);
const deskPath = 'junivo-v1/desk.json';
const conflict = { code: 'conflict' };

function fake() {
  const files = new Map();
  let rev = 0;
  class BlobPreconditionFailedError extends Error {}
  const sdk = {
    BlobPreconditionFailedError,
    async get(path, options) {
      assert.deepEqual(options, { token: 'mock-only', access: 'private', useCache: false });
      const file = files.get(path);
      return file ? { statusCode: 200, blob: { etag: file.etag }, stream: new Response(file.body).body } : null;
    },
    async put(path, body, options) {
      assert.equal(options.token, 'mock-only');
      assert.equal(options.access, 'private');
      assert.equal(options.addRandomSuffix, false);
      assert.equal(options.contentType, 'application/json');
      if (options.allowOverwrite) {
        assert.ok(options.ifMatch);
        if (options.ifMatch !== files.get(path)?.etag) throw new BlobPreconditionFailedError();
      } else {
        assert.equal(options.allowOverwrite, false);
        assert.ok(!('ifMatch' in options));
        if (files.has(path)) throw new Error('Vercel Blob: A blob with this pathname already exists.');
      }
      files.set(path, { body, etag: '"' + (++rev) + '"' });
    },
  };
  const store = createStore(env, sdk);
  return { store, files, sdk };
}

test('private uncached reads, encrypted writes and fresh versions with unique IVs', async () => {
  const { store, files, sdk } = fake();
  assert.deepEqual(await store.read('desk'), { data: null, etag: null });
  const fixture = { flag: 'synthetic-한글', entries: [1,2] };
  assert.equal(await store.write('desk', fixture, null), undefined);
  const first = files.get(deskPath);
  assert.ok(!first.body.includes('synthetic'));
  assert.ok(!first.body.includes('entries'));
  assert.deepEqual(await store.read('desk'), { data: fixture, etag: first.etag });
  const secondClient = createStore(env, sdk);
  assert.equal(await secondClient.write('desk', fixture, first.etag), undefined);
  const second = files.get(deskPath);
  assert.notEqual(JSON.parse(first.body).iv, JSON.parse(second.body).iv);
  assert.notEqual(first.etag, second.etag);
  assert.deepEqual(await store.read('desk'), { data: fixture, etag: second.etag });
});

test('create races and stale updates cannot replace newer records', async () => {
  const { store } = fake();
  await store.write(auth, { attempt: 1 }, null);
  const before = await store.read(auth);
  await assert.rejects(store.write(auth, { attempt: 2 }, null), conflict);
  assert.deepEqual(await store.read(auth), before);
  await store.write(auth, { attempt: 3 }, before.etag);
  await assert.rejects(store.write(auth, { attempt: 4 }, before.etag), conflict);
  assert.deepEqual((await store.read(auth)).data, { attempt: 3 });
});

test('authentication fails closed on moved records, wrong keys, damaged envelopes and plaintext', async () => {
  const { store, files, sdk } = fake();
  await store.write('desk', { flag: 'example' }, null);
  const file = files.get(deskPath);
  files.set('junivo-v1/' + auth + '.json', file);
  await assert.rejects(store.read(auth), /authenticate/);
  const changed = createStore({ ...env, PORTAL_DATA_KEY: randomBytes(32).toString('hex') }, sdk);
  await assert.rejects(changed.read('desk'), /authenticate/);
  for (const field of ['body','iv','tag']) {
    const packet = JSON.parse(file.body);
    const bytes = Buffer.from(packet[field], 'base64');
    bytes[0] ^= 1;
    packet[field] = bytes.toString('base64');
    files.set(deskPath, { ...file, body: JSON.stringify(packet) });
    await assert.rejects(store.read('desk'), /authenticate/);
  }
  for (const body of ['{}', 'null', 'bad JSON', '{"flag":"example"}']) {
    files.set(deskPath, { ...file, body });
    await assert.rejects(store.read('desk'), /authenticate/);
  }
});

test('rejects invalid keys, unsafe versions and malformed records without provider writes', async () => {
  for (const key of [undefined,'', '0'.repeat(63), 'x'.repeat(64)]) {
    assert.throws(() => createStore({ PORTAL_DATA_KEY: key }), /encryption/);
  }
  assert.throws(() => createStore({ ...env, BLOB_READ_WRITE_TOKEN: env.PORTAL_DATA_KEY }), /encryption/);
  assert.throws(() => createStore({ ...env, PORTAL_SECRET: env.PORTAL_DATA_KEY.toUpperCase() }), /encryption/);
  const { store, files } = fake();
  for (const record of ['../desk', 'desk.json', auth + '1', 'auth-' + '0'.repeat(63), null]) {
    await assert.rejects(store.read(record), /record key/);
    await assert.rejects(store.write(record, {}, null), /record key/);
  }
  for (const version of [undefined, '', '*', ' ', 'a,b', 'a\r\nb', true]) {
    await assert.rejects(store.write('desk', {}, version), /version/);
  }
  for (const value of [undefined, null, [], 'body', 1]) {
    await assert.rejects(store.write('desk', value, null), /object/);
  }
  assert.equal(files.size, 0);
});

test('unexpected responses and provider outages never look like missing records or conflicts', async () => {
  const failure = new Error('Service unavailable');
  const { store, sdk } = fake();
  for (const response of [undefined, { statusCode: 304 }, { statusCode: 200, stream: new Response('x').body, blob: {} }]) {
    sdk.get = async () => response;
    await assert.rejects(store.read('desk'), /response|version/);
  }
  sdk.get = sdk.put = async () => { throw failure; };
  await assert.rejects(store.read('desk'), err => err === failure);
  await assert.rejects(store.write('desk', {}, null), err => err === failure);
  for (const status of [409,412]) {
    sdk.put = async () => { throw Object.assign(new Error(), { status }); };
    await assert.rejects(store.write('desk', {}, '"v1"'), conflict);
  }
});
