import { createHash } from 'node:crypto';
import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { info } from '@actions/core';
import * as tc from '@actions/tool-cache';

const releases = 'https://github.com/mcarvin8/aplint/releases';

export function target(os: string, arch: string, musl = false) {
  const cpu = arch === 'arm64' ? 'aarch64' : arch === 'x64' ? 'x86_64' : null;
  if (!cpu) throw Error('Unsupported runner architecture');
  switch (os) {
    case 'linux':
      return `${cpu}-unknown-linux-${musl ? 'musl' : 'gnu'}`;
    case 'darwin':
      return `${cpu}-apple-darwin`;
    case 'win32':
      return `${cpu}-pc-windows-msvc`;
    default:
      throw Error('Unsupported runner OS');
  }
}

export async function resolveVersion(input: string) {
  let tag = input;
  if (tag === 'latest') {
    const response = await fetch(`${releases}/latest`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(30000),
    });
    const url = response.headers.get('location');
    if (!url?.startsWith(`${releases}/tag/`))
      throw Error(`Could not resolve the latest aplint release (HTTP ${response.status})`);
    tag = url.slice(`${releases}/tag/`.length);
  }
  if (!/^v?\d+\.\d+\.\d+$/.test(tag)) throw Error('Expected latest or a stable aplint version');
  return tag.replace(/^v/, '');
}

export function verify(data: Buffer, checksums: string, archive: string) {
  const digest = createHash('sha256').update(data).digest('hex');
  if (!checksums.split(/\r?\n/).some((line) => line.split(/\s+\*?/).join(' ') === `${digest} ${archive}`)) {
    throw Error(`Checksum mismatch for ${archive}`);
  }
}

export async function install(version: string) {
  const header =
    process.platform === 'linux'
      ? (process.report.getReport() as { header: { glibcVersionRuntime?: string } }).header
      : undefined;
  const triple = target(process.platform, process.arch, !!header && !header.glibcVersionRuntime);
  const binary = process.platform === 'win32' ? 'aplint.exe' : 'aplint';
  const cached = tc.find('aplint', version, triple);
  if (cached) {
    info(`Using cached aplint ${version}`);
    return join(cached, binary);
  }
  const stem = `aplint-v${version}-${triple}`;
  const archive = `${stem}.tar.gz`;
  const url = `${releases}/download/v${version}/`;
  const [file, hash] = await Promise.all([
    tc.downloadTool(url + archive),
    tc.downloadTool(`${url + stem}.sha256`),
  ]);
  verify(readFileSync(file), readFileSync(hash, 'utf8'), archive);
  const dir = await tc.extractTar(file);
  const exe = join(dir, binary);
  chmodSync(exe, 0o755);
  return join(await tc.cacheFile(exe, binary, 'aplint', version, triple), binary);
}
