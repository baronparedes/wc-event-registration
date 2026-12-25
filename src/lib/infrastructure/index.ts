export {
  supabase,
  createEdgeFunctionCaller,
  createEdgeFunctionTextCaller,
  createEdgeFunctionStreamCaller,
  createEdgeFunctionNdjsonStreamCaller,
} from './supabase';
export type { EdgeFunctionTextResponse, StreamCallerOptions } from './supabase';
export {
  clearActiveCaptchaToken,
  getActiveCaptchaToken,
  isCaptchaProtectedFunction,
  registerCaptchaResetHandler,
  requestCaptchaReset,
  setActiveCaptchaToken,
} from './captcha';
export {
  ATTENDANCE_DATA_SNAPSHOT_TTL_MS,
  clearAttendanceDataSnapshot,
  readAttendanceDataSnapshot,
  writeAttendanceDataSnapshot,
} from './attendanceDataSnapshot';
export type { AttendanceDataSnapshot } from './attendanceDataSnapshot';
export { logger } from './logger';
export {
  formatDateOnly,
  formatDayMonth,
  formatDateTime,
  formatTimeOnly,
  localDateTimeToUTC8ISO,
  toDatetimeLocal,
} from './dateFormat';
export {
  decodeOffsetCursor,
  formatPaginationSummary,
  getCurrentPageFromCursor,
  getPageCursor,
  getTotalPages,
} from './pagination';

export { parseErrorToJsonOrString } from './errorUtils';
export { parseCsvTextToRows } from './csvParser';
export { DOMPurify } from './dompurify';
export { fileToJpegDataUrl } from './imageUtils';
export {
  canCopyImageToClipboard,
  copyPngToClipboard,
  dataUrlToBlob,
  dataUrlToFile,
  delay,
  downloadDataUrl,
  ensureResourcesReady,
  isIOSDevice,
  isMobileDevice,
  renderToJpegDataUrl,
  renderToPngBlob,
  shareFiles,
  type RenderOptions,
  type ShareFilesOptions,
  type ShareFilesResult,
} from './share-image';

export {
  sanitizePhoneNumber,
  formatInternationalPhoneNumber,
  isValidPhoneNumber,
  buildSmsUri,
  buildViberChatUri,
  buildMailtoUri,
  getMessagingLinks,
  copyPhoneNumberToClipboard,
  type BuildSmsUriOptions,
  type BuildViberChatUriOptions,
  type BuildMailtoUriOptions,
  type MessagingLinksOptions,
  type MessagingLinks,
} from './messagingUtils';
