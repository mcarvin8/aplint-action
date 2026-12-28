import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = mkdtempSync(join(tmpdir(), 'aplint-action-'));
const bundle = fileURLToPath(new URL('../dist/index.cjs', import.meta.url));
const file = (name) => join(root, name);
function run(inputs = {}, status = 0) {
  const output = file('outputs');
  const summary = file('summary');
  writeFileSync(output, '');
  writeFileSync(summary, '');
  const env = {
    ...process.env,
    RUNNER_TEMP: root,
    RUNNER_TOOL_CACHE: file('tools'),
    GITHUB_OUTPUT: output,
    GITHUB_STEP_SUMMARY: summary,
    GITHUB_WORKSPACE: root,
    INPUT_VERSION: 'v0.10.5',
    INPUT_CACHE: 'false',
    'INPUT_FAIL-ON-FINDINGS': 'true',
    INPUT_PATHS: 'My File.cls',
    INPUT_SELECT: 'xpath',
    ...inputs,
  };
  const child = spawnSync(process.execPath, [bundle], { cwd: root, env, encoding: 'utf8' });
  assert.equal(child.status, status, child.stdout + child.stderr);
  const outputs = readFileSync(output, 'utf8');
  const value = (key) => outputs.split(`${key}<<`)[1]?.split(/\r?\n/)[1];
  return { log: child.stdout, value, summary: readFileSync(summary, 'utf8') };
}
try {
  writeFileSync(
    file('aplint.toml'),
    `[[xpath]]
name="NoDebug"
expression="//MethodCallExpression[@MethodName='debug']"
message="Remove debug logging"
`,
  );
  writeFileSync(file('My File.cls'), 'class Example {void f(){ System.debug(1); }}');
  const first = run({}, 1);
  assert.match(first.log, /::warning .*NoDebug.*Remove debug logging/);
  assert.equal(first.value('findings'), '1');
  assert.equal(first.value('warnings'), '1');
  assert.equal(first.value('exit-code'), '1');
  assert.match(first.summary, /aplint 0.10.5/);
  const report = run({ INPUT_FORMAT: 'sarif', 'INPUT_FAIL-ON-FINDINGS': 'false', INPUT_CACHE: 'true' });
  assert.match(report.log, /Using cached/);
  assert.equal(report.value('exit-code'), '1');
  assert.equal(JSON.parse(readFileSync(report.value('report'))).runs[0].results[0].ruleId, 'NoDebug');
  const bad = run({ INPUT_CONFIG: 'missing.toml', 'INPUT_FAIL-ON-FINDINGS': 'false' }, 1);
  assert.equal(bad.value('exit-code'), '2');
  writeFileSync(file('My File.cls'), 'class Example {}');
  const clean = run({ INPUT_FORMAT: 'json', 'INPUT_OUTPUT-FILE': 'report.json' });
  assert.equal(clean.value('exit-code'), '0');
  assert.deepEqual(JSON.parse(readFileSync(clean.value('report'))), []);
  console.log('Native action smoke test passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
