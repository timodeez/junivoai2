import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function pathFor(key) {
  if (typeof key !== 'string' || !/^(?:(?:desk|draft-quota)(?:-[a-z0-9]+)*|demo-quota|auth-[a-fA-F0-9]{64})$/.test(key)) {
    throw new TypeError('Invalid portal record key.');
  }
  return 'junivo-v1/' + key + '.json';
}

function checkEtag(tag) {
  // Only accept one concrete version. In particular, "*" is not a version.
  if (typeof tag !== 'string' || !/^(?:"[\x21\x23-\x7e]+"|[a-zA-Z0-9_.:-]+)$/.test(tag)) {
    throw new TypeError('Missing or invalid portal record version.');
  }
  return tag;
}

function seal(data, key, path) {
  if (!object(data)) throw new TypeError('Expected a portal record object.');
  const plain = JSON.stringify(data);
  if (!plain?.startsWith('{')) throw new TypeError('Invalid portal record.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(path));
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return JSON.stringify({
    v: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'),
    body: encrypted.toString('base64'),
  });
}

function decode(value) {
  if (typeof value !== 'string' || !value) throw new Error();
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value) throw new Error();
  return bytes;
}

function unseal(raw, key, path) {
  try {
    const packet = JSON.parse(raw);
    if (packet?.v !== 1 || Object.keys(packet).length !== 4) throw new Error();
    const iv = decode(packet.iv);
    const tag = decode(packet.tag);
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(path));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(decode(packet.body)), decipher.final()]);
    const data = JSON.parse(plain.toString('utf8'));
    if (!object(data)) throw new Error();
    return data;
  } catch {
    // Do not log untrusted payloads, decrypted values, or JSON parse excerpts.
    throw new Error('Unable to authenticate portal record.');
  }
}

function isConflict(error, sdk, creating) {
  const status = error?.statusCode ?? error?.status;
  if ((sdk.BlobPreconditionFailedError && error instanceof sdk.BlobPreconditionFailedError) ||
      error?.name === 'BlobPreconditionFailedError' || error?.code === 'precondition_failed' ||
      status === 412 || status === 409) return true;
  // The Blob SDK may return a generic bad-request error on duplicate creation.
  return creating && (error?.name === 'BlobAlreadyExistsError' || error?.code === 'already_exists' ||
    /already exists|already been uploaded|cannot overwrite an existing blob/i.test(error?.message ?? ''));
}

export function createStore(env = process.env, sdk) {
  const hex = env.PORTAL_DATA_KEY;
  if (typeof hex !== 'string' || !/^[a-f0-9]{64}$/i.test(hex) ||
      [env.PORTAL_SECRET, env.BLOB_READ_WRITE_TOKEN].some(s =>
        typeof s === 'string' && s.toLowerCase() === hex.toLowerCase())) {
    throw new Error('Configure an independent 32-byte portal encryption key.');
  }
  const key = Buffer.from(hex, 'hex');
  const access = { access: 'private' };
  if (env.BLOB_READ_WRITE_TOKEN) access.token = env.BLOB_READ_WRITE_TOKEN;

  return {
    async read(record) {
      const path = pathFor(record);
      const blob = sdk ?? await import('@vercel/blob');
      const result = await blob.get(path, { ...access, useCache: false });
      if (result === null) return { data: null, etag: null };
      if (result?.statusCode !== 200 || !result.stream) throw new Error('Incomplete portal record response.');
      const etag = checkEtag(result.blob?.etag);
      const raw = await new Response(result.stream).text();
      return { data: unseal(raw, key, path), etag };
    },

    async write(record, data, etag) {
      const path = pathFor(record);
      const condition = etag === null
        ? { allowOverwrite: false }
        : { allowOverwrite: true, ifMatch: checkEtag(etag) };
      const payload = seal(data, key, path);
      const blob = sdk ?? await import('@vercel/blob');
      try {
        await blob.put(path, payload, {
          ...access, ...condition, addRandomSuffix: false, contentType: 'application/json',
        });
      } catch (error) {
        if (isConflict(error, blob, etag === null)) {
          throw Object.assign(new Error('Portal record changed. Refresh before saving.'), { code: 'conflict' });
        }
        throw error;
      }
    },
  };
}
