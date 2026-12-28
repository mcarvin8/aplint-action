import { spawnSync } from 'node:child_process';

export type Options = {
  paths: string[];
  manifest: string[];
  config: string;
  select: string;
  ignore: string;
  baseline: string;
  cache: boolean;
  format: string;
};
export function args(o: Options) {
  if (!['github', 'json', 'sarif'].includes(o.format)) throw Error('Expected github, json or sarif format');
  const result = ['check', '--format', o.format === 'sarif' ? 'sarif' : 'json', '--exit-zero'];
  for (const key of ['config', 'select', 'ignore', 'baseline'] as const)
    if (o[key]) result.push(`--${key}=${o[key]}`);
  for (const file of o.manifest) result.push(`--manifest=${file}`);
  if (o.cache) result.push('--cache');
  return [...result, '--', ...(o.paths.length ? o.paths : ['.'])];
}

type Finding = {
  path: string;
  line: number;
  column: number;
  code: string;
  rule: string;
  message: string;
  severity: 'error' | 'warning' | 'info';
};
export function parse(raw: string, sarif: boolean) {
  const data = JSON.parse(raw);
  const counts = { errors: 0, warnings: 0, info: 0 };
  const findings: Finding[] = sarif ? [] : data;
  const levels = sarif
    ? data.runs[0].results.map((r: { level: string }) => r.level)
    : findings.map((d) => d.severity);
  for (const level of levels) {
    switch (level) {
      case 'error':
        counts.errors++;
        break;
      case 'warning':
        counts.warnings++;
        break;
      case 'note':
      case 'info':
        counts.info++;
        break;
      default:
        throw Error('Unexpected aplint severity');
    }
  }
  return { counts, findings, total: levels.length as number };
}

export function scan(exe: string, options: Options) {
  // Separate tool failures from findings, even when both normally return 1.
  const result = spawnSync(exe, args(options), { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr.trim() || 'aplint scan failed');
  return { raw: result.stdout, ...parse(result.stdout, options.format === 'sarif') };
}
