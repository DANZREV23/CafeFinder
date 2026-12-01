// server/src/scripts/auto-version.ts
import {
  applyAutoVersion,
  detectPendingChanges,
  VersionBumpLevel,
  VersionChangeType,
} from '../services/versioningService.js';

function parseArgs(argv: string[]) {
  const args: {
    dryRun: boolean;
    force: boolean;
    init: boolean;
    bump: VersionBumpLevel | 'auto';
    changeType?: VersionChangeType;
    note?: string;
  } = {
    dryRun: false,
    force: false,
    init: false,
    bump: 'auto',
  };

  for (const raw of argv) {
    if (raw === '--dry-run') args.dryRun = true;
    else if (raw === '--force') args.force = true;
    else if (raw === '--init') args.init = true;
    else if (raw.startsWith('--bump=')) {
      const val = raw.slice('--bump='.length).toLowerCase();
      if (val === 'patch' || val === 'minor' || val === 'major' || val === 'auto') {
        args.bump = val;
      }
    } else if (raw.startsWith('--type=')) {
      const val = raw.slice('--type='.length).toLowerCase();
      if (val === 'feature' || val === 'fix' || val === 'update') {
        args.changeType = val;
      }
    } else if (raw.startsWith('--note=')) {
      args.note = raw.slice('--note='.length);
    }
  }

  return args;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const note = opts.note || process.env.RELEASE_NOTE;

  if (opts.dryRun) {
    const pending = detectPendingChanges(process.cwd());
    console.log(
      `[AutoVersion]: Dry-run | current=v${pending.currentVersion} | hasChanges=${pending.hasChanges} | changedFiles=${pending.totalChangedFiles} | nextPatch=v${pending.nextPatchVersion}`
    );
    if (pending.hasChanges) {
      if (pending.added.length) console.log(`  + Added (${pending.added.length}): ${pending.added.slice(0, 10).join(', ')}`);
      if (pending.modified.length) console.log(`  ~ Modified (${pending.modified.length}): ${pending.modified.slice(0, 10).join(', ')}`);
      if (pending.removed.length) console.log(`  - Removed (${pending.removed.length}): ${pending.removed.slice(0, 10).join(', ')}`);
    }
    return;
  }

  const result = applyAutoVersion({
    bump: opts.bump,
    changeType: opts.changeType,
    note,
    force: opts.force,
    init: opts.init,
    actor: opts.init ? 'baseline-init' : opts.force ? 'manual-cli' : 'auto-build',
  });

  if (result.initialized) {
    console.log(
      `[AutoVersion]: Initialized versioning baseline at v${result.version} (fingerprint: ${result.fingerprint.slice(0, 12)}).`
    );
  } else if (result.bumped) {
    const count =
      result.changedFiles.added.length +
      result.changedFiles.modified.length +
      result.changedFiles.removed.length;
    console.log(
      `[AutoVersion]: Detected ${count} updated file(s). Auto-incremented version v${result.previousVersion} -> v${result.version} (${result.bumpType}) and updated CHANGELOG.md.`
    );
  } else {
    console.log(
      `[AutoVersion]: No workspace updates detected since last release. Staying at v${result.version}.`
    );
  }
}

main();
