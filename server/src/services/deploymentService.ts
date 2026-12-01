// server/src/services/deploymentService.ts
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { metricsService } from './metricsService.js';
import {
  applyAutoVersion,
  detectPendingChanges,
  getChangelogData,
  readPackageJsonVersion,
  readVersionState,
  VersionBumpLevel,
  VersionChangeType,
} from './versioningService.js';

export enum DeploymentStatus {
  PENDING = 'PENDING',
  BUILDING = 'BUILDING',
  MIGRATING = 'MIGRATING',
  RESTARTING = 'RESTARTING',
  VERIFYING = 'VERIFYING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  ROLLED_BACK = 'ROLLED_BACK',
}

export interface ReleaseMetadata {
  application: string;
  version: string;
  previousVersion?: string;
  environment: string;
  buildId: string;
  buildTime: string;
  nodeVersion: string;
  schemaVersion?: string;
  changeFingerprint?: string;
  releaseSummary?: string;
  pendingChanges?: {
    initialized: boolean;
    hasChanges: boolean;
    totalChangedFiles: number;
    nextPatchVersion: string;
    nextMinorVersion: string;
    nextMajorVersion: string;
    added: string[];
    modified: string[];
    removed: string[];
    categories: {
      frontend: number;
      backend: number;
      database: number;
      config: number;
      other: number;
    };
  };
  uptime: number;
  platform: string;
}

export class DeploymentService {
  private readPackageJson(): any {
    try {
      const pkgPath = path.resolve(process.cwd(), 'package.json');
      if (fs.existsSync(pkgPath)) {
        return JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      }
    } catch (err) {
      console.error('[DeploymentService]: Error reading package.json:', err);
    }
    return null;
  }

  /**
   * Returns safe release metadata to administrators without exposing secrets.
   */
  getReleaseMetadata(): ReleaseMetadata {
    const manifestPath = path.resolve(process.cwd(), 'release.json');
    const distManifestPath = path.resolve(process.cwd(), 'dist', 'release.json');

    let manifest: any = {};
    if (fs.existsSync(manifestPath)) {
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      } catch (e) {}
    } else if (fs.existsSync(distManifestPath)) {
      try {
        manifest = JSON.parse(fs.readFileSync(distManifestPath, 'utf-8'));
      } catch (e) {}
    }

    const pkg = this.readPackageJson();
    const versionState = readVersionState(process.cwd());
    const pendingChanges = detectPendingChanges(process.cwd());
    const latestEntry = versionState?.history?.[0];
    const pkgVersion = pkg?.version || readPackageJsonVersion(process.cwd());

    const version = pkgVersion || manifest.version || process.env.APP_VERSION || '1.0.9';
    const buildId = manifest.commit || manifest.buildId || 'build-current';
    const buildTime = manifest.buildTime || versionState?.lastUpdated || new Date().toISOString();

    return {
      application: 'CafeFinder',
      version,
      previousVersion: manifest.previousVersion || versionState?.previousVersion || latestEntry?.previousVersion,
      environment: process.env.NODE_ENV || 'development',
      buildId,
      buildTime,
      nodeVersion: process.version,
      schemaVersion: manifest.schemaVersion || 'prisma-v6.4.1',
      changeFingerprint: manifest.changeFingerprint || versionState?.fingerprint?.slice(0, 12),
      releaseSummary: manifest.releaseSummary || latestEntry?.summary,
      pendingChanges: {
        initialized: pendingChanges.initialized,
        hasChanges: pendingChanges.hasChanges,
        totalChangedFiles: pendingChanges.totalChangedFiles,
        nextPatchVersion: pendingChanges.nextPatchVersion,
        nextMinorVersion: pendingChanges.nextMinorVersion,
        nextMajorVersion: pendingChanges.nextMajorVersion,
        added: pendingChanges.added,
        modified: pendingChanges.modified,
        removed: pendingChanges.removed,
        categories: pendingChanges.categories,
      },
      uptime: process.uptime(),
      platform: `${process.platform}-${process.arch}`,
    };
  }

  getChangelog(limit: number = 25) {
    return getChangelogData(process.cwd(), limit);
  }

  async bumpAndDocumentVersion(params: {
    bump?: VersionBumpLevel | 'auto';
    changeType?: VersionChangeType;
    note?: string;
    force?: boolean;
    actorEmail?: string;
  }) {
    const result = applyAutoVersion({
      rootDir: process.cwd(),
      bump: params.bump || 'patch',
      changeType: params.changeType || 'update',
      note: params.note,
      force: params.force ?? false,
      actor: params.actorEmail || 'admin-console',
    });

    if (result.bumped || result.initialized) {
      const rootDir = process.cwd();
      const manifestPath = path.resolve(rootDir, 'release.json');
      let existingManifest: any = {};
      if (fs.existsSync(manifestPath)) {
        try {
          existingManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        } catch {}
      }

      const updatedManifest = {
        ...existingManifest,
        version: result.version,
        previousVersion: result.previousVersion,
        buildTime: new Date().toISOString(),
        commit: existingManifest.commit || `rel-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        changeFingerprint: result.fingerprint.slice(0, 12),
        releaseSummary: result.entry?.summary || existingManifest.releaseSummary,
        platform: `${process.platform}-${process.arch}`,
      };

      fs.writeFileSync(manifestPath, JSON.stringify(updatedManifest, null, 2), 'utf-8');
      const distDir = path.resolve(rootDir, 'dist');
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.resolve(distDir, 'release.json'), JSON.stringify(updatedManifest, null, 2), 'utf-8');
      }
    }

    if (result.bumped) {
      try {
        await prisma.deploymentRecord.create({
          data: {
            deploymentId: `ver_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            version: result.version,
            environment: process.env.NODE_ENV || 'development',
            status: DeploymentStatus.SUCCEEDED,
            migrationStatus: 'SYNCED',
            healthStatus: 'HEALTHY',
            completedAt: new Date(),
            details: {
              type: 'VERSION_INCREMENT',
              previousVersion: result.previousVersion,
              bumpType: result.bumpType,
              summary: result.entry?.summary,
              changedFiles: result.changedFiles,
            },
          },
        });
      } catch (err) {
        console.warn('[DeploymentService]: Failed to persist deployment record for version bump:', err);
      }

      metricsService.recordEvent(
        'INFO',
        'version.incremented',
        `Application version incremented from v${result.previousVersion} to v${result.version}`
      );
    }

    return result;
  }

  /**
   * Get deployment history with pagination
   */
  async getDeployments(params: { page?: number; limit?: number }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 10));
    const skip = (page - 1) * limit;

    const [total, deployments] = await Promise.all([
      prisma.deploymentRecord.count(),
      prisma.deploymentRecord.findMany({
        skip,
        take: limit,
        orderBy: { startedAt: 'desc' },
      }),
    ]);

    return {
      deployments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get latest deployment record
   */
  async getLatestDeployment() {
    try {
      return await prisma.deploymentRecord.findFirst({
        orderBy: { startedAt: 'desc' },
      });
    } catch {
      return null;
    }
  }

  /**
   * Record deployment start
   */
  async createDeploymentRecord(data: {
    deploymentId: string;
    version: string;
    environment: string;
    details?: any;
  }) {
    const record = await prisma.deploymentRecord.create({
      data: {
        deploymentId: data.deploymentId,
        version: data.version,
        environment: data.environment,
        status: DeploymentStatus.PENDING,
        details: data.details || {},
      },
    });

    metricsService.recordEvent(
      'INFO',
      'deployment.started',
      `Deployment ${data.deploymentId} (v${data.version}) initiated in ${data.environment}`
    );

    return record;
  }

  /**
   * Update deployment status
   */
  async updateDeploymentStatus(
    deploymentId: string,
    status: DeploymentStatus,
    extra?: {
      migrationStatus?: string;
      healthStatus?: string;
      rollbackStatus?: string;
      details?: any;
      completedAt?: Date;
    }
  ) {
    const current = await prisma.deploymentRecord.findUnique({
      where: { deploymentId },
    });

    if (!current) {
      console.warn(`[DeploymentService]: Deployment record ${deploymentId} not found`);
      return null;
    }

    const mergedDetails = {
      ...(typeof current.details === 'object' && current.details !== null ? current.details : {}),
      ...(extra?.details || {}),
    };

    const record = await prisma.deploymentRecord.update({
      where: { deploymentId },
      data: {
        status,
        migrationStatus: extra?.migrationStatus ?? current.migrationStatus,
        healthStatus: extra?.healthStatus ?? current.healthStatus,
        rollbackStatus: extra?.rollbackStatus ?? current.rollbackStatus,
        details: mergedDetails,
        completedAt: extra?.completedAt ?? (status === DeploymentStatus.SUCCEEDED || status === DeploymentStatus.FAILED || status === DeploymentStatus.ROLLED_BACK ? new Date() : undefined),
      },
    });

    let eventLevel: 'INFO' | 'WARN' | 'ERROR' = 'INFO';
    let eventName = `deployment.${status.toLowerCase()}`;

    if (status === DeploymentStatus.FAILED) {
      eventLevel = 'ERROR';
    } else if (status === DeploymentStatus.ROLLED_BACK) {
      eventLevel = 'WARN';
    }

    metricsService.recordEvent(
      eventLevel,
      eventName,
      `Deployment ${deploymentId} transitioned to ${status}`
    );

    return record;
  }

  /**
   * Cleans up old release directories (simulated or real depending on environment)
   */
  async cleanupOldReleases(): Promise<number> {
    const releasesDir = path.resolve(process.cwd(), 'releases');
    if (!fs.existsSync(releasesDir)) {
      return 0;
    }

    try {
      const dirs = fs.readdirSync(releasesDir);
      const now = Date.now();
      const maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
      let removedCount = 0;

      for (const dir of dirs) {
        const dirPath = path.join(releasesDir, dir);
        const stats = fs.statSync(dirPath);
        const age = now - stats.mtime.getTime();

        if (age > maxAge) {
          fs.rmSync(dirPath, { recursive: true, force: true });
          removedCount++;
        }
      }

      if (removedCount > 0) {
        console.log(`[DeploymentService]: Cleaned up ${removedCount} old release directories.`);
      }
      return removedCount;
    } catch (err) {
      console.error('[DeploymentService]: Failed to cleanup old releases:', err);
      return 0;
    }
  }
}

export const deploymentService = new DeploymentService();
