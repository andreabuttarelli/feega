import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FailureClass, FAILURES, failureClassOf, failureReportOf } from './failure-class';
import { StepFailure, commandFailure } from './step-failure';

const SIGNALS: [FailureClass, string][] = [
  [FailureClass.VendorAsset, 'pnpm: not available: vendor/pnpm-pack.bin is not served here (HTTP 404)'],
  [FailureClass.WasmBinding, '[rolldown] Downloading @rolldown/binding-wasm32-wasi@1.2.6 on WebContainer'],
  [FailureClass.NativeBinary, 'Error: Could not load the "sharp" module using the linux-x64 runtime'],
  [FailureClass.PeerConflict, 'npm error code ERESOLVE\nnpm error Could not resolve dependency'],
  [FailureClass.PackageManager, 'npm error code EUNSUPPORTEDPROTOCOL\nnpm error Unsupported URL Type "workspace:": workspace:*'],
  [FailureClass.PackageManager, 'npm error Unsupported URL Type "catalog:": catalog:'],
  [FailureClass.Integrity, 'npm error code EINTEGRITY\nnpm error Integrity checksum failed when using sha512'],
  [FailureClass.NodeVersion, 'npm warn EBADENGINE Unsupported engine { required: { node: ">=22" } }'],
  [FailureClass.Network, 'TypeError: Failed to fetch https://dl.deno.land/release/v1.0.0/deno.zip'],
  [FailureClass.Env, 'MissingPublishableKeyError: Missing publishable key'],
  [FailureClass.Memory, 'RangeError: Array buffer allocation failed'],
  [FailureClass.FrameworkSync, 'svelte-kit sync exited with 1'],
  [FailureClass.DevServer, 'the dev server did not answer on port 5173'],
  [FailureClass.Config, 'failed to load config from /app/vite.config.ts']
];

for (const [expected, line] of SIGNALS) {
  test(`${expected}: a log line with its signal is told apart`, () => {
    assert.equal(failureClassOf(line), expected);
  });
}

test('a failure nobody knows is Unknown, never a guess', () => {
  assert.equal(failureClassOf('something odd happened'), FailureClass.Unknown);
});

test('the vendor asset wins over the wasm binding it was fetched for', () => {
  const log = '[rolldown] Downloading @rolldown/binding-wasm32-wasi@1.2.6 on WebContainer\npnpm: not available: vendor/pnpm-pack.bin is not served here (HTTP 404)';

  assert.equal(failureClassOf(log), FailureClass.VendorAsset);
});

test('every class but Unknown has a hint in plain words', () => {
  const classes = new Set(FAILURES.map((row) => row.kind));

  assert.equal(classes.size, FAILURES.length);
  assert.ok(FAILURES.every((row) => row.hint.length > 0 && !row.hint.includes('\n')));
});

test('a failed step names the step, the command and the last lines it printed', () => {
  const output = Array.from({ length: 15 }, (_, i) => `line ${i + 1}`).join('\n');

  const failure = commandFailure({ step: 'install', command: 'npm install', code: 1, output });

  assert.ok(failure instanceof StepFailure);
  assert.equal(failure.step, 'install');
  assert.ok(failure.message.startsWith('npm install exited with 1\n'));
  assert.ok(failure.message.endsWith('line 15'));
  assert.ok(!failure.message.includes('line 5\n'));
});

test('a command that exits 0 is no failure', () => {
  assert.equal(commandFailure({ step: 'install', command: 'npm install', code: 0, output: '' }), null);
});

test('the report carries the step, the class and the hint for the failure screen and the telemetry', () => {
  const failure = commandFailure({ step: 'install', command: 'npm install', code: 1, output: 'npm error code ERESOLVE' }) as StepFailure;

  const report = failureReportOf(failure, '');

  assert.equal(report.step, 'install');
  assert.equal(report.kind, FailureClass.PeerConflict);
  assert.ok(report.line.startsWith('npm install exited with 1'));
  assert.ok(report.line.includes(report.hint));
});

test('an error that is no step takes its class from the log tail', () => {
  const report = failureReportOf(new Error('Feega exited with code 1 before the editor opened'), 'Error: Cannot find module x\nfailed to load config from /app/vite.config.ts');

  assert.equal(report.kind, FailureClass.Config);
  assert.equal(report.step, 'boot');
});
