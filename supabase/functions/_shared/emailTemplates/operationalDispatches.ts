import { escapeHtml, renderBaseEmailLayout } from './base.ts';

export interface PowerAutomateBatchEmailParams {
  batchLabel: string;
  batchId: string;
  category: string;
  count: number;
  createdAt: string;
}

export function buildPowerAutomateBatchEmailHtml(params: PowerAutomateBatchEmailParams): string {
  const { batchLabel, batchId, category, count, createdAt } = params;
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Automated <strong>${escapeHtml(batchLabel)}</strong> batch for Power Automate processing.</p>
    <ul style="margin:0 0 12px 0;padding-left:20px;">
      <li><strong>Batch ID:</strong> ${escapeHtml(batchId)}</li>
      <li><strong>Batch Type:</strong> ${escapeHtml(category)}</li>
      <li><strong>Count:</strong> ${count}</li>
      <li><strong>Timestamp:</strong> ${escapeHtml(createdAt)}</li>
    </ul>
    <p style="margin:0;">Please ensure your Power Automate flow is active to process the attached <code>batch-emails.json</code> file.</p>
  `.trim();

  return renderBaseEmailLayout({
    title: `Power Automate Batch (${batchId})`,
    heading: 'Power Automate Batch Dispatch',
    bodyHtml,
  });
}

export interface SundayExcuseExportEmailParams {
  targetSundayDate: string;
  recordCount: number;
}

export function buildSundayExcuseExportEmailHtml(params: SundayExcuseExportEmailParams): string {
  const { targetSundayDate, recordCount } = params;
  const bodyHtml = `
    <p style="margin:0 0 8px 0;">Attached is the Sunday excuse request export for <strong>${escapeHtml(targetSundayDate)}</strong>.</p>
    <p style="margin:0;">Records: <strong>${recordCount}</strong></p>
  `.trim();

  return renderBaseEmailLayout({
    title: `Sunday Excuse Requests (${targetSundayDate})`,
    heading: 'Sunday Excuse Request Export',
    bodyHtml,
  });
}
