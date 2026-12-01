// server/src/scripts/test-auto-version.ts
import fs from 'fs';
import path from 'path';
import os from 'os';
import assert from 'assert';
import {
  applyAutoVersion,
  detectPendingChanges,
  getChangelogData,
  incrementSemver,
} from '../services/versioningService.js';

function runTests() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cafefinder-autoversion-'));
  console.log(`[AutoVersionTest]: Running isolated test suite in ${tmpRoot}`);

  try {
    // 1. Setup baseline workspace at v1.0.9
    fs.mkdirSync(path.join(tmpRoot, 'client', 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, 'server', 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, 'prisma'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpRoot, 'package.json'),
      JSON.stringify(
        {
          name: 'cafefinder',
          version: '1.0.9',
          dependencies: { express: '^4.21.2' },
        },
        null,
        2
      ) + '\n'
    );
    fs.writeFileSync(path.join(tmpRoot, 'client', 'src', 'App.tsx'), 'export const App = () => null;\n');
    fs.writeFileSync(path.join(tmpRoot, 'server', 'src', 'index.ts'), 'console.log("v1.0.9");\n');
    fs.writeFileSync(path.join(tmpRoot, 'prisma', 'schema.prisma'), 'model Cafe { id String @id }\n');

    // Semver unit checks
    assert.strictEqual(incrementSemver('1.0.9', 'patch'), '1.0.10');
    assert.strictEqual(incrementSemver('1.0.10', 'minor'), '1.1.0');
    assert.strictEqual(incrementSemver('1.1.0', 'major'), '2.0.0');

    // 2. Initialize baseline at 1.0.9
    const initRes = applyAutoVersion({
      rootDir: tmpRoot,
      init: true,
      note: 'Baseline v1.0.9 initialization',
      actor: 'test-runner',
    });
    assert.strictEqual(initRes.initialized, true);
    assert.strictEqual(initRes.version, '1.0.9');
    assert.strictEqual(initRes.bumped, false);
    assert.ok(fs.existsSync(path.join(tmpRoot, 'version-state.json')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'CHANGELOG.md')));
    console.log('[PASS] 1. Baseline initialized cleanly at v1.0.9');

    // 3. Idempotent build without changes stays at 1.0.9
    const noChangeRes = applyAutoVersion({ rootDir: tmpRoot });
    assert.strictEqual(noChangeRes.bumped, false);
    assert.strictEqual(noChangeRes.version, '1.0.9');
    console.log('[PASS] 2. Re-running with no source/schema changes keeps v1.0.9');

    // 4. Modify backend file & add new client component -> auto-increments 1.0.9 -> 1.0.10
    fs.writeFileSync(path.join(tmpRoot, 'server', 'src', 'index.ts'), 'console.log("updated fix");\n');
    fs.writeFileSync(path.join(tmpRoot, 'client', 'src', 'Banner.tsx'), 'export const Banner = () => null;\n');

    const pendingBefore = detectPendingChanges(tmpRoot);
    assert.strictEqual(pendingBefore.hasChanges, true);
    assert.strictEqual(pendingBefore.totalChangedFiles, 2);
    assert.strictEqual(pendingBefore.nextPatchVersion, '1.0.10');

    const bump1 = applyAutoVersion({
      rootDir: tmpRoot,
      changeType: 'fix',
      note: 'Fixed startup banner rendering and updated backend log',
      actor: 'auto-build',
    });
    assert.strictEqual(bump1.bumped, true);
    assert.strictEqual(bump1.previousVersion, '1.0.9');
    assert.strictEqual(bump1.version, '1.0.10');
    assert.ok(bump1.changedFiles.added.includes('client/src/Banner.tsx'));
    assert.ok(bump1.changedFiles.modified.includes('server/src/index.ts'));

    const pkgAfter1 = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'package.json'), 'utf-8'));
    assert.strictEqual(pkgAfter1.version, '1.0.10');

    const changelog1 = getChangelogData(tmpRoot);
    assert.strictEqual(changelog1.currentVersion, '1.0.10');
    assert.strictEqual(changelog1.entries.length, 2);
    assert.ok(changelog1.markdown.includes('## [1.0.10]'));
    assert.ok(changelog1.markdown.includes('Fixed startup banner rendering'));
    assert.ok(changelog1.markdown.includes('client/src/Banner.tsx'));
    console.log('[PASS] 3. Source updates auto-incremented v1.0.9 -> v1.0.10 and documented files in CHANGELOG.md');

    // 5. Re-running immediately after bump is idempotent at 1.0.10
    const repeatAfter1 = applyAutoVersion({ rootDir: tmpRoot });
    assert.strictEqual(repeatAfter1.bumped, false);
    assert.strictEqual(repeatAfter1.version, '1.0.10');
    console.log('[PASS] 4. Repeated run after bump stays idempotent at v1.0.10');

    // 6. Forced minor release increment 1.0.10 -> 1.1.0
    const minorBump = applyAutoVersion({
      rootDir: tmpRoot,
      bump: 'minor',
      changeType: 'feature',
      note: 'Added new feature milestone',
      force: true,
      actor: 'admin@cafefinder.local',
    });
    assert.strictEqual(minorBump.bumped, true);
    assert.strictEqual(minorBump.version, '1.1.0');
    assert.strictEqual(minorBump.previousVersion, '1.0.10');
    console.log('[PASS] 5. Minor version bump v1.0.10 -> v1.1.0 documented cleanly');

    console.log('====================================================');
    console.log('ALL AUTO-VERSIONING TESTS PASSED! (5/5)');
    console.log('====================================================');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests();
