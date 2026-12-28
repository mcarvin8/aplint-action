import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as core from '@actions/core';
import { install, resolveVersion } from './install.ts';
import { scan } from './lint.ts';

async function main() {
  const input = core.getInput;
  const format = input('format') || 'github';
  const output = input('output-file');
  if (output && format === 'github') throw Error('output-file requires json or sarif format');
  const fail = core.getBooleanInput('fail-on-findings');
  const version = await resolveVersion(input('version') || 'latest');
  core.setOutput('version', version);
  core.info(`Running aplint ${version}`);
  const exe = await install(version);
  const { raw, counts, findings, total } = scan(exe, {
    format,
    paths: core.getMultilineInput('paths'),
    manifest: core.getMultilineInput('manifest'),
    select: input('select'),
    ignore: input('ignore'),
    config: input('config'),
    baseline: input('baseline'),
    cache: core.getBooleanInput('cache'),
  });
  if (format === 'github') {
    for (const d of findings) {
      const annotate =
        d.severity === 'error' ? core.error : d.severity === 'warning' ? core.warning : core.notice;
      annotate(d.message, {
        title: d.code === d.rule ? d.code : `${d.code} ${d.rule}`,
        file: d.path,
        startLine: d.line,
        startColumn: d.column,
      });
    }
  } else {
    const path = resolve(output || `aplint.${format}`);
    writeFileSync(path, raw, { flag: 'wx' });
    core.setOutput('report', path);
  }
  for (const [key, value] of Object.entries(counts)) core.setOutput(key, value);
  core.setOutput('findings', total);
  core.setOutput('exit-code', total ? 1 : 0);
  const result =
    total +
    ' findings (' +
    counts.errors +
    ' errors, ' +
    counts.warnings +
    ' warnings, ' +
    counts.info +
    ' info)';
  core.info(result);
  if (process.env.GITHUB_STEP_SUMMARY)
    await core.summary.addHeading(`aplint ${version}`, 3).addRaw(result, true).write();
  if (total && fail) core.setFailed(`aplint reported ${total} findings`);
}
main().catch((error: unknown) => {
  core.setOutput('exit-code', 2);
  core.setFailed(error instanceof Error ? error.message : String(error));
});
