export type {
  AttendeeKind,
  CheckInStatus,
  AttendanceTimeslotConfig,
  AttendanceSettings,
  CheckInResult,
  AttendanceCheckInRealtimeEvent,
  AttendanceSlotPayload,
  TimeslotAttendanceRecord,
  AttendanceSlotRecord,
  AttendanceSlotAttendee,
  AttendanceSlotSummary,
  AttendanceAnswer,
  RegistrantAttendanceRow,
  AttendanceAnswerSummary,
  RegistrationAnswerSummary,
  AttendeeSearchResult,
  SearchAttendeesInput,
  CheckInAttendeeInput,
  UnregisteredMember,
  UnregisteredMembersReportInput,
  ExportUnregisteredMembersCsvInput,
  AttendanceSlotRecordInsertEvent,
} from './types';

export type {
  AttendanceSettingsInput,
  UpdateAttendanceSettingsInput,
  AttendanceSlotPayloadInput,
  AttendanceAnswerEntry,
  UpsertAttendanceAnswersInput,
  BulkAttendanceCsvRowInput,
  BulkUpsertAttendanceAnswersInput,
} from './schemas';

export { ATTENDEE_KINDS, CHECK_IN_STATUSES, CHECK_IN_STATUS_LABELS } from './metadata';
export {
  attendanceSettingsSchema,
  attendanceTimeslotConfigSchema,
  updateAttendanceSettingsSchema,
  attendanceSlotPayloadSchema,
  buildTimeslotSelectionSchema,
  upsertAttendanceAnswersSchema,
  buildBulkAttendanceCsvRowSchema,
  buildBulkAttendanceCsvRowsSchema,
  bulkUpsertAttendanceAnswersSchema,
} from './schemas';

export {
  hasAnyActiveWindow,
  isAutoWindowModeEnabled,
  normalizeAttendanceTimeslots,
  resolveActiveTimeslot,
} from './transforms';

export {
  parseCsvText,
  buildBulkAttendanceRowsFromCsv,
  type ParseCsvResult,
  type BuildBulkRowsResult,
} from './csv-parser';

export {
  convertHexToDecimal,
  tryConvertRfidInput,
  searchAttendeesWithRfidFallback,
} from './utils/rfid';

export {
  formatCompactSlotLabelsFromSlotRecords,
  formatCompactCheckedInSlotLabels,
} from './slot-labels';

export type {
  AttendanceAnswerTable,
  AttendanceAnswerTargetColumn,
  AttendanceAnswerUpsertRow,
  AttendanceSlotRecordRow,
  AttendanceCheckInRow,
  AttendanceRegistrationUserRow,
  AttendanceUserProfileRow,
  AttendancePublicRegistrationProfileRow,
  BulkUpsertAttendanceAnswersResponse,
  CheckInAttendeeSuccess,
  CheckInAttendeeError,
  CheckInAttendeeResponse,
  UpsertSavedViewPayload,
  UnregisteredMembersSuccess,
} from './api';
export {
  deleteAttendanceAnswers,
  upsertAttendanceAnswers,
  fetchAttendanceSlotRecords,
  fetchAttendanceCheckInsByIds,
  fetchAttendanceRegistrationUsers,
  fetchAttendanceUserProfiles,
  fetchAttendancePublicRegistrationProfiles,
  fetchAttendanceSavedView,
  fetchAttendanceSavedViews,
  fetchAttendanceSettings,
  bulkUpsertAttendanceAnswers,
  checkInAttendeeRaw,
  checkInAttendee,
  deleteAttendanceSavedView,
  updateAttendanceSettings,
  upsertAttendanceSavedView,
  fetchUnregisteredMembersReport,
  fetchEventAttendees,
  searchAttendees,
  downloadAttendanceCsv,
  exportAttendanceCsv,
  exportUnregisteredMembersCsv,
} from './api';
