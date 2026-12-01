// server/src/services/versioningService.ts
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type VersionBumpLevel = 'patch' | 'minor' | 'major';
export type VersionChangeType = 'feature' | 'fix' | 'update';

export interface ChangeCategories {
  frontend: number;
  backend: number;
  database: number;
  config: number;
  other: number;
}

export interface ChangelogEntry {
  version: string;
  previousVersion: string;
  bumpType: VersionBumpLevel | 'init';
  changeType: VersionChangeType;
  releasedAt: string;
  summary: string;
  note?: string;
  actor?: string;
  fingerprint: string;
  changedFiles: {
    added: string[];
    modified: string[];
    removed: string[];
  };
  categories: ChangeCategories;
}

export interface VersionState {
  version: string;
  previousVersion: string;
  lastUpdated: string;
  fingerprint: string;
  fileHashes: Record<string, string>;
  history: ChangelogEntry[];
}

export interface PendingChangesResult {
  initialized: boolean;
  hasChanges: boolean;
  currentVersion: string;
  nextPatchVersion: string;
  nextMinorVersion: string;
  nextMajorVersion: string;
  fingerprint: string;
  previousFingerprint: string | null;
  added: string[];
  modified: string[];
  removed: string[];
  totalChangedFiles: number;
  categories: ChangeCategories;
}

export interface AutoVersionOptions {
  rootDir?: string;
  bump?: VersionBumpLevel | 'auto';
  changeType?: VersionChangeType;
  note?: string;
  dryRun?: boolean;
  force?: boolean;
  init?: boolean;
  actor?: string;
}

export interface AutoVersionResult {
  bumped: boolean;
  initialized: boolean;
  version: string;
  previousVersion: string;
  bumpType: VersionBumpLevel | 'init' | 'none';
  fingerprint: string;
  changedFiles: {
    added: string[];
    modified: string[];
    removed: string[];
  };
  entry?: ChangelogEntry;
}

const DEFAULT_START_VERSION = '1.0.9';
const TRACKED_DIRS = ['client/src', 'server/src', 'prisma/migrations'];
const TRACKED_FILES = ['prisma/schema.prisma', 'vite.config.ts', 'tsconfig.json', 'metadata.json'];
const IGNORED_NAMES = new Set(['node_modules', 'dist', '.git', 'uploads', 'storage', 'backups', 'logs', '.gmp_cache', '.DS_Store']);
const MAX_HISTORY_ENTRIES = 50;
const CHANGELOG_HEADER = `# CafeFinder Changelog

All notable updates, new features, fixes, and automatic build version increments are documented in this file.
Versioning follows Semantic Versioning (\`MAJOR.MINOR.PATCH\`), starting from baseline **\`v1.0.9\`** with automatic change-detection increments during builds and releases.

`;

export function parseSemver(version: string): { major: number; minor: number; patch: number } {
  const cleaned = String(version || '').trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    return { major: 1, minor: 0, patch: 9 };
  }
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
  };
}

export function incrementSemver(version: string, level: VersionBumpLevel = 'patch'): string {
  const { major, minor, patch } = parseSemver(version);
  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

export function readPackageJsonVersion(rootDir: string = process.cwd()): string {
  const pkgPath = path.resolve(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return DEFAULT_START_VERSION;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    return pkg.version || DEFAULT_START_VERSION;
  } catch {
    return DEFAULT_START_VERSION;
  }
}

export function writePackageJsonVersion(nextVersion: string, rootDir: string = process.cwd()): void {
  const pkgPath = path.resolve(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return;
  const raw = fs.readFileSync(pkgPath, 'utf-8');
  const pkg = JSON.parse(raw);
  pkg.version = nextVersion;
  const trailingNewline = raw.endsWith('\n') ? '\n' : '';
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + trailingNewline, 'utf-8');
}

function hashBuffer(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkTrackedDir(absDir: string, rootDir: string, fileHashes: Record<string, string>) {
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_NAMES.has(entry.name)) continue;
    if (entry.name.endsWith('.log') || entry.name.endsWith('.pid') || entry.name.endsWith('.tmp')) continue;
    const fullPath = path.join(absDir, entry.name);
    if (entry.isDirectory()) {
      walkTrackedDir(fullPath, rootDir, fileHashes);
    } else if (entry.isFile()) {
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      fileHashes[relPath] = hashBuffer(fs.readFileSync(fullPath));
    }
  }
}

export function computeWorkspaceSnapshot(rootDir: string = process.cwd()): {
  fingerprint: string;
  fileHashes: Record<string, string>;
} {
  const fileHashes: Record<string, string> = {};

  for (const relDir of TRACKED_DIRS) {
    walkTrackedDir(path.resolve(rootDir, relDir), rootDir, fileHashes);
  }

  for (const relFile of TRACKED_FILES) {
    const fullPath = path.resolve(rootDir, relFile);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      fileHashes[relFile] = hashBuffer(fs.readFileSync(fullPath));
    }
  }

  // Track package.json structural fields (scripts, dependencies, devDependencies) WITHOUT version
  // so bumping package.json#version does not cause recursive changes.
  const pkgPath = path.resolve(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      const manifestSubset = {
        name: pkg.name,
        type: pkg.type,
        scripts: pkg.scripts || {},
        dependencies: pkg.dependencies || {},
        devDependencies: pkg.devDependencies || {},
      };
      fileHashes['package.json#manifest'] = hashBuffer(JSON.stringify(manifestSubset));
    } catch {
      fileHashes['package.json#manifest'] = hashBuffer(fs.readFileSync(pkgPath));
    }
  }

  const sortedEntries = Object.keys(fileHashes)
    .sort()
    .map((key) => `${key}:${fileHashes[key]}`);

  const sortedMap: Record<string, string> = {};
  for (const key of Object.keys(fileHashes).sort()) {
    sortedMap[key] = fileHashes[key];
  }

  return {
    fingerprint: hashBuffer(sortedEntries.join('\n')),
    fileHashes: sortedMap,
  };
}

function categorizeFiles(files: string[]): ChangeCategories {
  const categories: ChangeCategories = {
    frontend: 0,
    backend: 0,
    database: 0,
    config: 0,
    other: 0,
  };

  for (const file of files) {
    if (file.startsWith('client/')) categories.frontend++;
    else if (file.startsWith('server/')) categories.backend++;
    else if (file.startsWith('prisma/')) categories.database++;
    else if (
      file.startsWith('package.json') ||
      file === 'vite.config.ts' ||
      file === 'tsconfig.json' ||
      file === 'metadata.json'
    ) {
      categories.config++;
    } else {
      categories.other++;
    }
  }

  return categories;
}

export function readVersionState(rootDir: string = process.cwd()): VersionState | null {
  const statePath = path.resolve(rootDir, 'version-state.json');
  if (!fs.existsSync(statePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(statePath, 'utf-8')) as VersionState;
  } catch {
    return null;
  }
}

export function writeVersionState(state: VersionState, rootDir: string = process.cwd()): void {
  const statePath = path.resolve(rootDir, 'version-state.json');
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', 'utf-8');
}

export function detectPendingChanges(rootDir: string = process.cwd()): PendingChangesResult {
  const state = readVersionState(rootDir);
  const currentVersion = state?.version || readPackageJsonVersion(rootDir) || DEFAULT_START_VERSION;
  const snapshot = computeWorkspaceSnapshot(rootDir);

  if (!state) {
    return {
      initialized: false,
      hasChanges: false,
      currentVersion,
      nextPatchVersion: incrementSemver(currentVersion, 'patch'),
      nextMinorVersion: incrementSemver(currentVersion, 'minor'),
      nextMajorVersion: incrementSemver(currentVersion, 'major'),
      fingerprint: snapshot.fingerprint,
      previousFingerprint: null,
      added: [],
      modified: [],
      removed: [],
      totalChangedFiles: 0,
      categories: { frontend: 0, backend: 0, database: 0, config: 0, other: 0 },
    };
  }

  const prevHashes = state.fileHashes || {};
  const added: string[] = [];
  const modified: string[] = [];
  const removed: string[] = [];

  for (const [file, hash] of Object.entries(snapshot.fileHashes)) {
    if (!(file in prevHashes)) {
      added.push(file);
    } else if (prevHashes[file] !== hash) {
      modified.push(file);
    }
  }

  for (const file of Object.keys(prevHashes)) {
    if (!(file in snapshot.fileHashes)) {
      removed.push(file);
    }
  }

  const allChanged = [...added, ...modified, ...removed];
  const hasChanges = snapshot.fingerprint !== state.fingerprint && allChanged.length > 0;

  return {
    initialized: true,
    hasChanges,
    currentVersion,
    nextPatchVersion: incrementSemver(currentVersion, 'patch'),
    nextMinorVersion: incrementSemver(currentVersion, 'minor'),
    nextMajorVersion: incrementSemver(currentVersion, 'major'),
    fingerprint: snapshot.fingerprint,
    previousFingerprint: state.fingerprint,
    added,
    modified,
    removed,
    totalChangedFiles: allChanged.length,
    categories: categorizeFiles(allChanged),
  };
}

function buildAutoSummary(entry: {
  changeType: VersionChangeType;
  note?: string;
  added: string[];
  modified: string[];
  removed: string[];
  categories: ChangeCategories;
}): string {
  if (entry.note && entry.note.trim().length > 0) {
    return entry.note.trim();
  }

  const parts: string[] = [];
  if (entry.categories.backend > 0) parts.push(`${entry.categories.backend} backend file(s)`);
  if (entry.categories.frontend > 0) parts.push(`${entry.categories.frontend} frontend file(s)`);
  if (entry.categories.database > 0) parts.push(`${entry.categories.database} database/schema file(s)`);
  if (entry.categories.config > 0) parts.push(`${entry.categories.config} build/config item(s)`);
  if (entry.categories.other > 0) parts.push(`${entry.categories.other} other file(s)`);

  const scope = parts.length > 0 ? parts.join(', ') : 'manual release increment';
  if (entry.changeType === 'fix') return `Automatic fix release covering ${scope}.`;
  if (entry.changeType === 'feature') return `Automatic feature release covering ${scope}.`;
  return `Automatic release update covering ${scope}.`;
}

function formatChangelogMarkdownSection(entry: ChangelogEntry): string {
  const dateStr = entry.releasedAt.slice(0, 10);
  const headingLabel =
    entry.changeType === 'fix'
      ? 'Fixed'
      : entry.changeType === 'feature'
        ? 'Added'
        : 'Updated';

  const lines: string[] = [
    `## [${entry.version}] - ${dateStr} (${entry.bumpType === 'init' ? 'baseline' : `auto-${entry.bumpType}`})`,
    `- **Summary**: ${entry.summary}`,
  ];

  if (entry.previousVersion && entry.bumpType !== 'init') {
    lines.push(`- **Previous Version**: \`v${entry.previousVersion}\` -> \`v${entry.version}\``);
  }
  if (entry.actor) {
    lines.push(`- **Triggered By**: ${entry.actor}`);
  }
  lines.push(`- **Fingerprint**: \`${entry.fingerprint.slice(0, 12)}\``);

  const totalFiles =
    entry.changedFiles.added.length +
    entry.changedFiles.modified.length +
    entry.changedFiles.removed.length;

  if (totalFiles > 0) {
    lines.push(`- **${headingLabel} Scope**: Frontend (${entry.categories.frontend}), Backend (${entry.categories.backend}), Database (${entry.categories.database}), Config (${entry.categories.config})`);

    const previewLimit = 15;
    const formatBucket = (label: string, items: string[]) => {
      if (items.length === 0) return;
      const shown = items.slice(0, previewLimit).map((f) => `\`${f}\``).join(', ');
      const extra = items.length > previewLimit ? ` (+${items.length - previewLimit} more)` : '';
      lines.push(`  - **${label}** (${items.length}): ${shown}${extra}`);
    };

    formatBucket('Added', entry.changedFiles.added);
    formatBucket('Modified', entry.changedFiles.modified);
    formatBucket('Removed', entry.changedFiles.removed);
  }

  return lines.join('\n') + '\n';
}

export function prependChangelogEntry(entry: ChangelogEntry, rootDir: string = process.cwd()): void {
  const changelogPath = path.resolve(rootDir, 'CHANGELOG.md');
  const section = formatChangelogMarkdownSection(entry);

  if (!fs.existsSync(changelogPath)) {
    fs.writeFileSync(changelogPath, CHANGELOG_HEADER + section, 'utf-8');
    return;
  }

  const existing = fs.readFileSync(changelogPath, 'utf-8');
  const firstEntryIdx = existing.search(/^## \[/m);
  if (firstEntryIdx === -1) {
    const base = existing.trimEnd();
    fs.writeFileSync(changelogPath, `${base}\n\n${section}`, 'utf-8');
    return;
  }

  const head = existing.slice(0, firstEntryIdx).trimEnd();
  const tail = existing.slice(firstEntryIdx);
  fs.writeFileSync(changelogPath, `${head}\n\n${section}\n${tail}`, 'utf-8');
}

export function applyAutoVersion(options: AutoVersionOptions = {}): AutoVersionResult {
  const rootDir = options.rootDir || process.cwd();
  const dryRun = Boolean(options.dryRun);
  const force = Boolean(options.force);
  const init = Boolean(options.init);
  const changeType: VersionChangeType = options.changeType || 'update';
  const requestedBump = options.bump || 'auto';

  const pkgVersion = readPackageJsonVersion(rootDir);
  const snapshot = computeWorkspaceSnapshot(rootDir);
  const existingState = readVersionState(rootDir);

  // First-time baseline initialization (no version-state.json yet or explicit --init)
  if (!existingState || init) {
    const baselineVersion = pkgVersion || DEFAULT_START_VERSION;
    const prevHistory = existingState?.history || [];
    const baselineEntry: ChangelogEntry = {
      version: baselineVersion,
      previousVersion: existingState?.version || baselineVersion,
      bumpType: 'init',
      changeType,
      releasedAt: new Date().toISOString(),
      summary:
        options.note?.trim() ||
        'Initialized automated change-detection versioning and release documentation baseline.',
      note: options.note?.trim(),
      actor: options.actor || 'cli',
      fingerprint: snapshot.fingerprint,
      changedFiles: { added: [], modified: [], removed: [] },
      categories: { frontend: 0, backend: 0, database: 0, config: 0, other: 0 },
    };

    if (!dryRun) {
      const hasExistingEntryForVersion = prevHistory.some((h) => h.version === baselineVersion);
      const nextHistory = hasExistingEntryForVersion
        ? prevHistory
        : [baselineEntry, ...prevHistory].slice(0, MAX_HISTORY_ENTRIES);

      writePackageJsonVersion(baselineVersion, rootDir);
      writeVersionState(
        {
          version: baselineVersion,
          previousVersion: existingState?.previousVersion || '1.0.0',
          lastUpdated: baselineEntry.releasedAt,
          fingerprint: snapshot.fingerprint,
          fileHashes: snapshot.fileHashes,
          history: nextHistory,
        },
        rootDir
      );

      const changelogPath = path.resolve(rootDir, 'CHANGELOG.md');
      if (!fs.existsSync(changelogPath)) {
        prependChangelogEntry(baselineEntry, rootDir);
      }
    }

    return {
      bumped: false,
      initialized: true,
      version: baselineVersion,
      previousVersion: existingState?.version || baselineVersion,
      bumpType: 'init',
      fingerprint: snapshot.fingerprint,
      changedFiles: { added: [], modified: [], removed: [] },
      entry: baselineEntry,
    };
  }

  const pending = detectPendingChanges(rootDir);
  const currentVersion = existingState.version || pkgVersion || DEFAULT_START_VERSION;

  if (!pending.hasChanges && !force) {
    // Ensure package.json stays aligned with version-state.json if out of sync
    if (!dryRun && pkgVersion !== currentVersion) {
      writePackageJsonVersion(currentVersion, rootDir);
    }
    return {
      bumped: false,
      initialized: false,
      version: currentVersion,
      previousVersion: existingState.previousVersion || currentVersion,
      bumpType: 'none',
      fingerprint: pending.fingerprint,
      changedFiles: { added: [], modified: [], removed: [] },
    };
  }

  const resolvedBump: VersionBumpLevel =
    requestedBump === 'auto'
      ? ((process.env.VERSION_BUMP_LEVEL as VersionBumpLevel) || 'patch')
      : requestedBump;

  const validBump: VersionBumpLevel =
    resolvedBump === 'major' || resolvedBump === 'minor' || resolvedBump === 'patch'
      ? resolvedBump
      : 'patch';

  const nextVersion = incrementSemver(currentVersion, validBump);
  const resolvedChangeType: VersionChangeType =
    options.changeType ||
    (pending.added.length > 0 && pending.categories.database > 0 ? 'feature' : 'update');

  const summary = buildAutoSummary({
    changeType: resolvedChangeType,
    note: options.note,
    added: pending.added,
    modified: pending.modified,
    removed: pending.removed,
    categories: pending.categories,
  });

  const entry: ChangelogEntry = {
    version: nextVersion,
    previousVersion: currentVersion,
    bumpType: validBump,
    changeType: resolvedChangeType,
    releasedAt: new Date().toISOString(),
    summary,
    note: options.note?.trim() || undefined,
    actor: options.actor || 'auto-build',
    fingerprint: pending.fingerprint,
    changedFiles: {
      added: pending.added,
      modified: pending.modified,
      removed: pending.removed,
    },
    categories: pending.categories,
  };

  if (!dryRun) {
    writePackageJsonVersion(nextVersion, rootDir);
    prependChangelogEntry(entry, rootDir);
    writeVersionState(
      {
        version: nextVersion,
        previousVersion: currentVersion,
        lastUpdated: entry.releasedAt,
        fingerprint: pending.fingerprint,
        fileHashes: snapshot.fileHashes,
        history: [entry, ...(existingState.history || [])].slice(0, MAX_HISTORY_ENTRIES),
      },
      rootDir
    );
  }

  return {
    bumped: true,
    initialized: false,
    version: nextVersion,
    previousVersion: currentVersion,
    bumpType: validBump,
    fingerprint: pending.fingerprint,
    changedFiles: entry.changedFiles,
    entry,
  };
}

export function getChangelogData(rootDir: string = process.cwd(), limit: number = 25): {
  currentVersion: string;
  previousVersion: string;
  lastUpdated: string | null;
  fingerprint: string | null;
  pending: PendingChangesResult;
  entries: ChangelogEntry[];
  markdown: string;
} {
  const state = readVersionState(rootDir);
  const pending = detectPendingChanges(rootDir);
  const changelogPath = path.resolve(rootDir, 'CHANGELOG.md');
  const markdown = fs.existsSync(changelogPath)
    ? fs.readFileSync(changelogPath, 'utf-8')
    : '';

  const boundedLimit = Math.min(50, Math.max(1, limit || 25));

  return {
    currentVersion: state?.version || readPackageJsonVersion(rootDir) || DEFAULT_START_VERSION,
    previousVersion: state?.previousVersion || DEFAULT_START_VERSION,
    lastUpdated: state?.lastUpdated || null,
    fingerprint: state?.fingerprint || null,
    pending,
    entries: (state?.history || []).slice(0, boundedLimit),
    markdown,
  };
}
