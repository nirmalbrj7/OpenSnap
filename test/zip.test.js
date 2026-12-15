import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync, crc32 } from 'node:zlib';
import { createZip } from '../scripts/zip.mjs';

function readEntries(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let p = zip.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(zip.readUInt32LE(p), 0x02014b50);
    const method = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const csize = zip.readUInt32LE(p + 20);
    const nameLen = zip.readUInt16LE(p + 28);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString('utf8', p + 46, p + 46 + nameLen);
    const lNameLen = zip.readUInt16LE(local + 26);
    const start = local + 30 + lNameLen;
    const body = zip.subarray(start, start + csize);
    const data = method === 8 ? inflateRawSync(body) : body;
    assert.equal(crc32(data) >>> 0, crc, `crc of ${name}`);
    out[name] = data.toString('utf8');
    p += 46 + nameLen;
  }
  return out;
}

test('zip round-trips stored and deflated files', () => {
  const files = [
    { name: 'b/long.txt', data: Buffer.from('hello '.repeat(200)) },
    { name: 'a.json', data: Buffer.from('{}') },
  ];
  const entries = readEntries(createZip(files));
  assert.deepEqual(Object.keys(entries), ['a.json', 'b/long.txt']);
  assert.equal(entries['b/long.txt'], 'hello '.repeat(200));
});

test('zip output is reproducible', () => {
  const files = [{ name: 'x', data: Buffer.from('same') }];
  assert.ok(createZip(files).equals(createZip(files)));
});
