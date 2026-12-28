import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveVersion, target, verify } from '../src/install.ts';
import { args, parse } from '../src/lint.ts';

test('maps all eight native targets and rejects unsupported runners', () => {
  for (const [arch, cpu] of [
    ['x64', 'x86_64'],
    ['arm64', 'aarch64'],
  ]) {
    assert.equal(target('linux', arch), `${cpu}-unknown-linux-gnu`);
    assert.equal(target('linux', arch, true), `${cpu}-unknown-linux-musl`);
    assert.equal(target('darwin', arch), `${cpu}-apple-darwin`);
    assert.equal(target('win32', arch), `${cpu}-pc-windows-msvc`);
  }
  assert.throws(() => target('linux', 'ia32'));
  assert.throws(() => target('freebsd', 'x64'));
});
test('accepts stable pins only', async () => {
  for (const pin of ['0.10.5', 'v0.10.5']) assert.equal(await resolveVersion(pin), '0.10.5');
  for (const pin of ['v1', '../main', 'nightly', '0.10.5-rc1']) await assert.rejects(resolveVersion(pin));
});
test('checksum must match both bytes and file name', () => {
  const sum = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  tool.tar.gz';
  verify(Buffer.from('abc'), sum, 'tool.tar.gz');
  assert.throws(() => verify(Buffer.from('xyz'), sum, 'tool.tar.gz'));
  assert.throws(() => verify(Buffer.from('abc'), sum, 'other.tar.gz'));
});
test('passes literal paths after the option terminator and repeats manifests', () => {
  const options = {
    format: 'github',
    config: 'a b.toml',
    manifest: ['one.xml', 'two.xml'],
    select: 'xpath,flow',
    ignore: 'AL401',
    baseline: 'old.json',
    cache: true,
    paths: ['foo bar', '--fix'],
  };
  assert.deepEqual(args(options), [
    'check',
    '--format',
    'json',
    '--exit-zero',
    '--config=a b.toml',
    '--select=xpath,flow',
    '--ignore=AL401',
    '--baseline=old.json',
    '--manifest=one.xml',
    '--manifest=two.xml',
    '--cache',
    '--',
    'foo bar',
    '--fix',
  ]);
  assert.throws(() => args({ ...options, format: 'xml' }));
});
test('normalizes SARIF and JSON severities', () => {
  const json = parse(JSON.stringify(['info', 'warning', 'error'].map((severity) => ({ severity }))), false);
  const sarif = parse(
    JSON.stringify({ runs: [{ results: ['note', 'warning', 'error'].map((level) => ({ level })) }] }),
    true,
  );
  assert.deepEqual(json.counts, { errors: 1, warnings: 1, info: 1 });
  assert.deepEqual(json.counts, sarif.counts);
  assert.equal(sarif.total, 3);
  assert.throws(() => parse('not json', false));
});
