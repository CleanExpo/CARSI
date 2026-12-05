import { existsSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = 'data/courses/wireless-environmental-monitoring-sensor-to-service/acceptance';
const expectedTest = 'requires exact registration and both native assessment passes before completion';
export function requireCompleteReport(report) {
  const suites = report?.testResults;
  if (report?.success !== true || report.numTotalTests !== 1 || report.numPassedTests !== 1 ||
      report.numFailedTests !== 0 || (report.numPendingTests ?? 0) !== 0 ||
      (report.numTodoTests ?? 0) !== 0 || (report.numPendingTestSuites ?? 0) !== 0 ||
      !Array.isArray(suites) || suites.length !== 1 || suites[0].status !== 'passed') {
    throw new Error('GP809 acceptance lacks a complete non-skipped passing report');
  }
  const assertions = suites[0].assertionResults;
  if (!Array.isArray(assertions) || assertions.length !== 1 || assertions[0].status !== 'passed' ||
      assertions[0].fullName !== expectedTest ||
      !suites[0].name.endsWith('/native-completion.pg.test.ts')) {
    throw new Error('GP809 expected native fixture did not fully execute');
  }
}
const externalTargets = [
  { mount: '/Volumes/Mini Mini 2T Storage', tmp: '/Volumes/Mini Mini 2T Storage/hot/tmp', uuid: '76BBC342-8EFB-4758-A917-2884994A95AB' },
  { mount: '/Volumes/Storage Unit', tmp: '/Volumes/Storage Unit/ccw-agent/tmp', uuid: '26197317-E479-4856-A823-11F9999EC1CD' },
];
// Pure validation seam: controls supply observations without mounting or writing anything.
export function requireConfiguredExternalTmp({ configuredTmp, requestedTmp, mounts, volume, realpath }) {
  if (!configuredTmp || !requestedTmp || resolve(requestedTmp) !== resolve(configuredTmp)) throw new Error('TMP differs from source-configured TMP');
  const target = externalTargets.find(t => resolve(configuredTmp) === t.tmp);
  if (!target || !mounts.split('\n').some(line => line.includes(` on ${target.mount} (`))) throw new Error('Configured TMP is not on a mounted approved external volume');
  if (volume.mount !== target.mount || volume.uuid.toUpperCase() !== target.uuid) throw new Error('External volume identity mismatch');
  const realMount = realpath(target.mount);
  const realTmp = realpath(configuredTmp);
  const within = relative(realMount, realTmp);
  if (realMount !== target.mount || !within || within === '..' || within.startsWith('../') || isAbsolute(within) || realTmp !== target.tmp) throw new Error('External TMP realpath escapes configured boundary');
  return realTmp;
}
function volumeIdentity(mount) {
  const info = spawnSync('/usr/sbin/diskutil', ['info', '-plist', mount], { encoding: 'utf8' });
  if (info.status !== 0) throw new Error('Cannot verify external volume');
  const value = key => {
    const result = spawnSync('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', '-'], { input: info.stdout, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`Missing external volume ${key}`);
    return result.stdout.trim();
  };
  return { mount: value('MountPoint'), uuid: value('VolumeUUID') };
}
function main() {
  for (const file of ['native-completion.pg.test.ts', 'registration-readback.sql', 'vitest.config.ts']) {
    if (!existsSync(join(root, file))) throw new Error(`Missing acceptance fixture: ${file}`);
  }
  const guard = spawnSync('/bin/bash', ['-c', String.raw`source /Users/phill-mac/.config/ccw-external-storage.env && printf '%s\n' "$TMPDIR"`], { encoding: 'utf8' });
  if (guard.status !== 0) throw new Error('Storage guard refused; native acceptance NOT RUN');
  const configuredTmp = guard.stdout.trim();
  const target = externalTargets.find(t => t.tmp === resolve(configuredTmp));
  if (!target) throw new Error('Unknown source-configured external TMP');
  const mounted = spawnSync('/sbin/mount', [], { encoding: 'utf8' });
  if (mounted.status !== 0) throw new Error('Cannot inspect actual mounts');
  const checkedTmp = requireConfiguredExternalTmp({ configuredTmp, requestedTmp: process.env.TMPDIR, mounts: mounted.stdout, volume: volumeIdentity(target.mount), realpath: realpathSync });
  const dir = mkdtempSync(join(checkedTmp, 'gp809-native-'));
  const report = join(dir, 'vitest.json');
  const run = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', `${root}/vitest.config.ts`, '--reporter=json', `--outputFile=${report}`], { stdio: 'inherit' });
  if (run.status !== 0 || run.error || !existsSync(report)) throw new Error(`Native fixture failed or produced no report; evidence directory: ${dir}`);
  requireCompleteReport(JSON.parse(readFileSync(report, 'utf8')));
  console.log(`GP809 native acceptance PASS; structured evidence: ${report}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
