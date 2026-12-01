import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { BiExportFormat, BiReportCategory, BiReportScope, BiReportStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { auditService } from './auditService.js';
import { biAnalyticsService, BiQueryParams } from './biAnalyticsService.js';
import { DEFAULT_PLATFORM_TIMEZONE, resolveBiDateWindow } from '../utils/biDateUtils.js';

const EXPORT_DIR = path.resolve(process.cwd(), 'uploads', 'bi-reports');
const MAX_EXPORT_ROWS = 5000;

/**
 * Neutralizes CSV/Excel spreadsheet formula injection (OWASP CSV Injection Prevention).
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Strip control newlines for single-cell safety
  str = str.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const trimmedStart = str.replace(/^[\s\u00A0]+/, '');
  if (/^[=+\-@\t\r]/.test(trimmedStart) || /^[\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

export function escapeCsvField(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (safe.includes('"') || safe.includes(',') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function sanitizeFilenameSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'report';
}

export interface ExportTablePayload {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
  metadataLines: string[];
}

export interface CreateReportExportInput {
  scope: BiReportScope;
  category: BiReportCategory;
  format: BiExportFormat;
  cafeId?: string | null;
  actorUserId: string;
  actorRole: string;
  scheduleId?: string | null;
  query: BiQueryParams;
}

class BiExportService {
  private ensureExportDir() {
    if (!fs.existsSync(EXPORT_DIR)) {
      fs.mkdirSync(EXPORT_DIR, { recursive: true });
    }
  }

  private async buildTableForRequest(input: CreateReportExportInput): Promise<{
    table: ExportTablePayload;
    timezone: string;
    datePreset: string;
    periodStart: Date;
    periodEnd: Date;
  }> {
    if (input.scope === BiReportScope.PLATFORM) {
      if (input.actorRole !== 'ADMIN') {
        throw new AppError('Only administrators can export platform-wide reports.', 403, 'FORBIDDEN_PLATFORM_EXPORT');
      }
      const win = resolveBiDateWindow({
        ...input.query,
        timezone: input.query.timezone || DEFAULT_PLATFORM_TIMEZONE,
      });

      const exec = await biAnalyticsService.getAdminExecutiveReport(input.query);
      const rows: Array<Array<string | number>> = [];

      rows.push(['Platform Footprint', 'Total Users', exec.platformFootprint.totalUsers, 'Count']);
      rows.push(['Platform Footprint', 'Active Users', exec.platformFootprint.activeUsers, 'Count']);
      rows.push(['Platform Footprint', 'Published Cafes', exec.platformFootprint.publishedCafes, 'Count']);
      rows.push(['Platform Footprint', 'Open Support Cases', exec.platformFootprint.openSupportCases, 'Count']);
      rows.push(['Platform Footprint', 'Escalated Disputes', exec.platformFootprint.escalatedDisputes, 'Count']);
      rows.push(['Period Activity', 'New Users', exec.periodActivity.newUsers.current, 'Count']);
      rows.push(['Period Activity', 'Approved Reviews', exec.periodActivity.approvedReviews.current, 'Count']);
      rows.push(['Period Activity', 'Reservation Inquiries (Non-Spam)', exec.periodActivity.reservationInquiries.current, 'Count']);

      for (const f of exec.financialByCurrency) {
        rows.push([`Financial (${f.currency})`, 'Gross Order Value (Placed)', f.grossOrderValue, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Paid Order Revenue', f.paidOrderValue, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Confirmed Refunds', f.confirmedRefundsAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Net Merchandise Sales', f.netSalesAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Average Paid Order Value', f.averageOrderValuePaid, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Promotional Discounts Given', f.promotionalDiscountsAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Gift Card Sales (Prepaid)', f.giftCardSalesAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Gift Card Redemptions', f.giftCardRedeemedAmount, f.currency]);
      }

      for (const [cur, adRev] of Object.entries(exec.advertisingRevenueByCurrency)) {
        rows.push([`Advertising (${cur})`, 'Verified Paid Ad Revenue', Number(adRev), cur]);
      }

      for (const topCafe of exec.topCafesByPaidOrders) {
        rows.push([
          `Top Cafes (${topCafe.currency})`,
          `${topCafe.cafeName} (${topCafe.city}) — ${topCafe.paidOrderCount} paid orders`,
          topCafe.paidOrderValue,
          topCafe.currency,
        ]);
      }

      return {
        table: {
          title: 'CafeFinder Platform Executive BI Report',
          subtitle: `Period: ${win.localStartDate} to ${win.localEndDate} (${win.timezone})`,
          headers: ['Section', 'Metric / Item', 'Value', 'Unit / Currency'],
          rows: rows.slice(0, MAX_EXPORT_ROWS),
          metadataLines: [
            `Scope: PLATFORM`,
            `Timezone: ${win.timezone}`,
            `Period: ${win.localStartDate} to ${win.localEndDate}`,
            `Compare Mode: ${win.compareMode}`,
            `PII Included: No (Aggregate metrics only)`,
          ],
        },
        timezone: win.timezone,
        datePreset: win.preset,
        periodStart: win.start,
        periodEnd: win.end,
      };
    }

    // CAFE scope
    if (!input.cafeId) {
      throw new AppError('cafeId is required for cafe-scoped exports.', 400, 'CAFE_ID_REQUIRED');
    }
    const cafeCtx = await biAnalyticsService.resolveCafeContext(
      input.cafeId,
      input.actorUserId,
      input.actorRole
    );
    const win = resolveBiDateWindow({
      ...input.query,
      timezone: input.query.timezone || cafeCtx.timezone,
    });

    const rows: Array<Array<string | number>> = [];
    let title = `${cafeCtx.name} — Business Intelligence Report`;

    if (input.category === BiReportCategory.PRODUCTS) {
      title = `${cafeCtx.name} — Product & Inventory Performance`;
      const prod = await biAnalyticsService.getOwnerProductAnalytics(
        input.cafeId,
        input.actorUserId,
        input.actorRole,
        { ...input.query, limit: 100, page: 1 }
      );
      for (const p of prod.products) {
        rows.push([
          p.name,
          p.sku || 'N/A',
          p.categoryName,
          p.status,
          p.unitsOrdered,
          p.unitsPaid,
          p.unitsReturned,
          `${p.returnRatePercent}%`,
          p.paidRevenue,
          p.currency,
        ]);
      }
      return {
        table: {
          title,
          subtitle: `Period: ${win.localStartDate} to ${win.localEndDate} (${win.timezone})`,
          headers: [
            'Product Name',
            'SKU',
            'Category',
            'Status',
            'Units Ordered',
            'Units Paid',
            'Units Returned',
            'Return Rate',
            'Paid Revenue',
            'Currency',
          ],
          rows: rows.slice(0, MAX_EXPORT_ROWS),
          metadataLines: [
            `Scope: CAFE (${cafeCtx.name})`,
            `Timezone: ${win.timezone}`,
            `Period: ${win.localStartDate} to ${win.localEndDate}`,
            `PII Included: No`,
          ],
        },
        timezone: win.timezone,
        datePreset: win.preset,
        periodStart: win.start,
        periodEnd: win.end,
      };
    }

    if (input.category === BiReportCategory.SALES) {
      title = `${cafeCtx.name} — Sales, Orders & Refunds Report`;
      const sales = await biAnalyticsService.getOwnerSalesAnalytics(
        input.cafeId,
        input.actorUserId,
        input.actorRole,
        input.query
      );
      for (const f of sales.financialByCurrency) {
        rows.push([`Financial (${f.currency})`, 'Gross Order Value', f.grossOrderValue, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Paid Order Value', f.paidOrderValue, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Confirmed Refunds', f.confirmedRefundsAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Net Sales', f.netSalesAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Avg Paid Order Value', f.averageOrderValuePaid, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Promo Discounts', f.promotionalDiscountsAmount, f.currency]);
      }
      for (const t of sales.trendSeries) {
        for (const [cur, val] of Object.entries(t.paidRevenueByCurrency)) {
          rows.push(['Daily Trend', `${t.period} (${t.paidOrders} paid / ${t.totalOrders} total)`, val, cur]);
        }
      }
    } else {
      const overview = await biAnalyticsService.getOwnerOverview(
        input.cafeId,
        input.actorUserId,
        input.actorRole,
        input.query
      );
      for (const f of overview.financialByCurrency) {
        rows.push([`Financial (${f.currency})`, 'Gross Merchandise Value', f.grossOrderValue, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Paid Order Revenue', f.paidOrderValue, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Confirmed Refunds', f.confirmedRefundsAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Net Sales', f.netSalesAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Gift Card Sales (Prepaid)', f.giftCardSalesAmount, f.currency]);
        rows.push([`Financial (${f.currency})`, 'Gift Card Redemptions', f.giftCardRedeemedAmount, f.currency]);
      }
      rows.push(['Discovery', 'Organic Profile Views', overview.operationalKpis.organicProfileViews.current, 'Views']);
      rows.push(['Advertising', 'Verified Ad Impressions', overview.operationalKpis.verifiedAdImpressions, 'Impressions']);
      rows.push(['Advertising', 'Verified Ad Clicks', overview.operationalKpis.verifiedAdClicks, 'Clicks']);
      rows.push(['Reputation', 'Approved Reviews (Period)', overview.operationalKpis.approvedReviews.current, 'Reviews']);
      rows.push(['Reputation', 'Period Approved Avg Rating', overview.operationalKpis.periodApprovedAvgRating, 'Stars (1-5)']);
      rows.push(['Reservations', 'Reservation Inquiries (Non-Spam)', overview.operationalKpis.reservationInquiries.current, 'Inquiries']);
      rows.push(['Engagement', 'New Loyalty Enrollments', overview.operationalKpis.loyaltyEnrollments, 'Members']);
      rows.push(['Support', 'Open Support Cases', overview.operationalKpis.openSupportCasesCount, 'Cases']);
    }

    return {
      table: {
        title,
        subtitle: `Period: ${win.localStartDate} to ${win.localEndDate} (${win.timezone})`,
        headers: ['Category', 'Metric', 'Value', 'Unit / Currency'],
        rows: rows.slice(0, MAX_EXPORT_ROWS),
        metadataLines: [
          `Scope: CAFE (${cafeCtx.name})`,
          `Timezone: ${win.timezone}`,
          `Period: ${win.localStartDate} to ${win.localEndDate}`,
          `PII Included: No (Customer identifiers excluded)`,
        ],
      },
      timezone: win.timezone,
      datePreset: win.preset,
      periodStart: win.start,
      periodEnd: win.end,
    };
  }

  private async renderCsvBuffer(table: ExportTablePayload): Promise<Buffer> {
    const lines: string[] = [];
    lines.push(table.headers.map(escapeCsvField).join(','));
    for (const row of table.rows) {
      lines.push(row.map(escapeCsvField).join(','));
    }
    return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
  }

  private async renderXlsxBuffer(table: ExportTablePayload): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CafeFinder BI';
    workbook.created = new Date();

    const metaSheet = workbook.addWorksheet('Summary');
    metaSheet.addRow([sanitizeSpreadsheetCell(table.title)]);
    metaSheet.addRow([sanitizeSpreadsheetCell(table.subtitle)]);
    metaSheet.addRow([]);
    for (const m of table.metadataLines) {
      metaSheet.addRow([sanitizeSpreadsheetCell(m)]);
    }

    const dataSheet = workbook.addWorksheet('Report Data');
    dataSheet.addRow(table.headers.map((h) => sanitizeSpreadsheetCell(h)));
    dataSheet.getRow(1).font = { bold: true };
    for (const row of table.rows) {
      dataSheet.addRow(
        row.map((cell) => (typeof cell === 'number' ? cell : sanitizeSpreadsheetCell(cell)))
      );
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  private async renderPdfBuffer(table: ExportTablePayload): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      doc.fontSize(16).text(table.title, { align: 'left' });
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor('#555555').text(table.subtitle);
      doc.moveDown(0.5);

      for (const m of table.metadataLines) {
        doc.fontSize(9).fillColor('#666666').text(m);
      }
      doc.moveDown(1);

      doc.fontSize(10).fillColor('#111111').text(table.headers.join('  |  '), { underline: true });
      doc.moveDown(0.4);

      const maxPdfRows = Math.min(table.rows.length, 400);
      for (let i = 0; i < maxPdfRows; i++) {
        const line = table.rows[i].map((c) => String(c ?? '')).join('  |  ');
        doc.fontSize(9).fillColor('#222222').text(line);
      }

      if (table.rows.length > maxPdfRows) {
        doc.moveDown(0.5);
        doc.fontSize(8).fillColor('#777777').text(
          `Showing ${maxPdfRows} of ${table.rows.length} rows. Use CSV or XLSX for full row exports.`
        );
      }

      doc.end();
    });
  }

  async generateAndStoreExport(input: CreateReportExportInput) {
    this.ensureExportDir();
    const built = await this.buildTableForRequest(input);

    let buffer: Buffer;
    let ext: string;
    let mimeType: string;

    if (input.format === BiExportFormat.XLSX) {
      buffer = await this.renderXlsxBuffer(built.table);
      ext = 'xlsx';
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else if (input.format === BiExportFormat.PDF) {
      buffer = await this.renderPdfBuffer(built.table);
      ext = 'pdf';
      mimeType = 'application/pdf';
    } else {
      buffer = await this.renderCsvBuffer(built.table);
      ext = 'csv';
      mimeType = 'text/csv; charset=utf-8';
    }

    const safeSlug = sanitizeFilenameSlug(
      `${input.scope}-${input.category}-${built.datePreset}-${Date.now()}`
    );
    const randomSuffix = crypto.randomBytes(4).toString('hex');
    const filename = `${safeSlug}-${randomSuffix}.${ext}`;
    const fullPath = path.join(EXPORT_DIR, filename);
    fs.writeFileSync(fullPath, buffer);

    const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    const record = await prisma.analyticsReport.create({
      data: {
        scope: input.scope,
        category: input.category,
        format: input.format,
        status: BiReportStatus.COMPLETED,
        cafeId: input.scope === BiReportScope.CAFE ? input.cafeId || null : null,
        createdById: input.actorUserId,
        scheduleId: input.scheduleId || null,
        title: built.table.title.slice(0, 180),
        filename,
        mimeType,
        storagePath: `bi-reports/${filename}`,
        fileSizeBytes: buffer.length,
        rowCount: built.table.rows.length,
        checksumSha256,
        timezone: built.timezone,
        datePreset: built.datePreset,
        periodStart: built.periodStart,
        periodEnd: built.periodEnd,
        parametersJson: {
          ...input.query,
          scope: input.scope,
          category: input.category,
        } as unknown as Prisma.InputJsonValue,
        includesPii: false,
      },
    });

    await auditService.log({
      actorUserId: input.actorUserId,
      action: 'ANALYTICS_REPORT_EXPORTED',
      entityType: 'AnalyticsReport',
      entityId: record.id,
      details: {
        scope: input.scope,
        category: input.category,
        format: input.format,
        cafeId: record.cafeId,
        rowCount: record.rowCount,
        fileSizeBytes: record.fileSizeBytes,
      },
    });

    return { record, buffer };
  }

  async listReports(actorUserId: string, actorRole: string, cafeId?: string, limit = 30) {
    const where: Prisma.AnalyticsReportWhereInput = {};
    if (actorRole === 'ADMIN') {
      if (cafeId) where.cafeId = cafeId;
    } else {
      where.scope = BiReportScope.CAFE;
      where.cafe = { ownerId: actorUserId };
      if (cafeId) {
        await biAnalyticsService.resolveCafeContext(cafeId, actorUserId, actorRole);
        where.cafeId = cafeId;
      }
    }

    return prisma.analyticsReport.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
      select: {
        id: true,
        scope: true,
        category: true,
        format: true,
        status: true,
        cafeId: true,
        title: true,
        filename: true,
        mimeType: true,
        fileSizeBytes: true,
        rowCount: true,
        timezone: true,
        datePreset: true,
        periodStart: true,
        periodEnd: true,
        includesPii: true,
        createdAt: true,
        cafe: { select: { id: true, name: true } },
      },
    });
  }

  async getDownloadableReport(reportId: string, actorUserId: string, actorRole: string) {
    const report = await prisma.analyticsReport.findUnique({
      where: { id: reportId },
      include: { cafe: { select: { id: true, ownerId: true } } },
    });
    if (!report) {
      throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
    }

    if (actorRole !== 'ADMIN') {
      if (report.scope !== BiReportScope.CAFE) {
        throw new AppError('Forbidden: Platform reports require Admin access', 403, 'FORBIDDEN_REPORT_ACCESS');
      }
      const ownsCafe = report.cafe?.ownerId === actorUserId;
      const createdBySelf = report.createdById === actorUserId && Boolean(report.cafeId);
      if (!ownsCafe && !createdBySelf) {
        throw new AppError('Forbidden: You do not have access to this report', 403, 'FORBIDDEN_REPORT_ACCESS');
      }
    }

    if (!report.storagePath) {
      throw new AppError('Report file storage path missing', 404, 'REPORT_FILE_MISSING');
    }

    const baseName = path.basename(report.storagePath);
    const fullPath = path.join(EXPORT_DIR, baseName);
    if (!fs.existsSync(fullPath)) {
      throw new AppError('Report file not found on storage', 404, 'REPORT_FILE_MISSING');
    }

    const buffer = fs.readFileSync(fullPath);
    return { report, buffer };
  }
}

export const biExportService = new BiExportService();
