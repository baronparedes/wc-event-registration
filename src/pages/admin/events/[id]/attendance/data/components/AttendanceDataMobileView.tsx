import { Check, Minus, Pencil } from 'lucide-react';

import { ActionButton } from '@/components/ui/ActionLink';
import { Avatar } from '@/components/ui/Avatar';
import { ColorSwatchDisplay } from '@/components/ui/ColorSwatchDisplay';
import type {
  AttendanceAnswer,
  AttendeeSearchResult,
  RegistrantAttendanceRow,
} from '@/lib/domain/attendance';
import type { AttendanceField } from '@/lib/domain/attendance-fields';
import { type DynamicFieldRef, toDynamicFieldToken } from '@/lib/domain/attendance-views';

type AttendanceDataMobileViewProps = {
  registrants: RegistrantAttendanceRow[];
  visibleFields: DynamicFieldRef[];
  fields: AttendanceField[];
  attendeesByRegistrantKey: Map<string, AttendeeSearchResult>;
  canWrite: boolean;
  fetchImage?: boolean;
  onViewRegistrant: (registrant: RegistrantAttendanceRow) => void;
  onEditRegistrant: (registrant: RegistrantAttendanceRow) => void;
  countFilledAnswers: (answers: AttendanceAnswer[], fields: AttendanceField[]) => number;
  getRegistrantKey: (
    registrant: Pick<
      RegistrantAttendanceRow,
      'attendee_kind' | 'registration_id' | 'public_registration_id'
    >,
  ) => string;
  getVisibleFieldValue: (
    attendee: AttendeeSearchResult | undefined,
    field: DynamicFieldRef,
  ) => string;
};

export function AttendanceDataMobileView({
  registrants,
  visibleFields,
  fields,
  attendeesByRegistrantKey,
  canWrite,
  fetchImage = true,
  onViewRegistrant,
  onEditRegistrant,
  countFilledAnswers,
  getRegistrantKey,
  getVisibleFieldValue,
}: AttendanceDataMobileViewProps) {
  const shouldShowCheckInIndicator = visibleFields.some(
    (field) => toDynamicFieldToken(field) === 'member:check_in_status',
  );
  const shouldShowEmail = visibleFields.some(
    (field) => toDynamicFieldToken(field) === 'member:email',
  );
  const renderableFields = visibleFields.filter((field) => {
    const token = toDynamicFieldToken(field);
    return (
      token !== 'member:avatar' && token !== 'member:check_in_status' && token !== 'member:email'
    );
  });

  return (
    <div className="space-y-2 p-2">
      {registrants.map((registrant) => {
        const rowKey = getRegistrantKey(registrant);
        const filled = countFilledAnswers(registrant.answers, fields);
        const isCheckedIn = registrant.check_in_status === 'checked_in';
        const attendee = attendeesByRegistrantKey.get(rowKey);
        const shouldShowAvatar = visibleFields.some(
          (field) => toDynamicFieldToken(field) === 'member:avatar',
        );
        const compactMemberFields = renderableFields.filter((field) => {
          if (field.source === 'role') {
            return true;
          }

          if (field.source === 'category') {
            return true;
          }

          return field.source === 'member' && field.fieldKey === 'member_id';
        });
        const remainingFields = renderableFields.filter(
          (field) => !compactMemberFields.includes(field),
        );

        return (
          <article
            key={rowKey}
            className="cursor-pointer border-b border-border/80 bg-surface px-3 py-3 last:border-b-0 hover:bg-surface-hover"
            onClick={() => onViewRegistrant(registrant)}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-start gap-1">
                  {shouldShowAvatar && (
                    <Avatar
                      name={`${registrant.nickname} ${registrant.last_name}`}
                      avatarObjectKey={fetchImage ? attendee?.avatar_object_key : undefined}
                      size="md"
                      className="shrink-0"
                    />
                  )}
                  <p className="break-words font-semibold text-text self-center">
                    {registrant.nickname} {registrant.last_name}
                  </p>
                  {shouldShowCheckInIndicator && (
                    <span
                      role="img"
                      aria-label={isCheckedIn ? 'Checked In' : 'Not Checked In'}
                      title={isCheckedIn ? 'Checked In' : 'Not Checked In'}
                      className={`mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center self-center justify-center rounded-full print:hidden ${
                        isCheckedIn
                          ? 'bg-primary text-white'
                          : 'bg-surface-subtle text-text ring-1 ring-border'
                      }`}
                    >
                      {isCheckedIn ? <Check className="h-2 w-2" /> : <Minus className="h-2 w-2" />}
                    </span>
                  )}
                </div>
                {shouldShowEmail && attendee?.email && (
                  <p className="mt-0.5 break-words text-xs text-muted">{attendee.email}</p>
                )}
                {compactMemberFields.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {compactMemberFields.map((field) => {
                      const value = getVisibleFieldValue(attendee, field);
                      if (value === '—') {
                        return null;
                      }

                      return (
                        <span
                          key={`${rowKey}:compact:${field.source}:${field.fieldKey}`}
                          className={
                            toDynamicFieldToken(field) === 'member:member_id'
                              ? 'rounded bg-surface-subtle px-2 py-0.5 font-mono text-xs text-text'
                              : 'rounded bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700'
                          }
                        >
                          {value}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              {canWrite && (
                <div className="shrink-0">
                  <ActionButton
                    aria-label={
                      filled > 0 ? 'Edit attendance details' : 'Fill in attendance details'
                    }
                    title={filled > 0 ? 'Edit attendance details' : 'Fill in attendance details'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md no-underline hover:no-underline focus-visible:ring-2 focus-visible:ring-primary/50"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditRegistrant(registrant);
                    }}
                  >
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                  </ActionButton>
                </div>
              )}
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2">
              {remainingFields.map((field) => (
                <div
                  key={`${rowKey}:${field.source}:${field.fieldKey}`}
                  className="rounded-lg border border-border/70 bg-surface-subtle/60 px-2.5 py-1.5"
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {field.label}
                  </dt>
                  <dd className="mt-0.5 break-words whitespace-normal">
                    {(() => {
                      const token = toDynamicFieldToken(field);
                      if (token === 'member:checked_in_slot') {
                        const rawValue = getVisibleFieldValue(attendee, field);
                        const slotLabels =
                          rawValue === '—'
                            ? []
                            : rawValue
                                .split(',')
                                .map((value) => value.trim())
                                .filter((value) => value.length > 0);

                        if (slotLabels.length === 0) {
                          return <span className="text-sm text-muted">—</span>;
                        }

                        return (
                          <div className="flex flex-wrap gap-1">
                            {slotLabels.map((label, labelIndex) => (
                              <span
                                key={`${rowKey}:mobile-checked-slot:${label}:${labelIndex}`}
                                className="rounded border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-text"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        );
                      }

                      if (field.fieldType === 'color_picker') {
                        return (
                          <ColorSwatchDisplay
                            value={getVisibleFieldValue(attendee, field)}
                            fullWidth
                          />
                        );
                      }

                      return (
                        <span
                          className={
                            token === 'member:member_id'
                              ? 'rounded bg-surface-subtle px-2 py-0.5 font-mono text-xs text-text break-words whitespace-normal'
                              : 'text-sm text-text break-words whitespace-normal'
                          }
                        >
                          {getVisibleFieldValue(attendee, field)}
                        </span>
                      );
                    })()}
                  </dd>
                </div>
              ))}
            </dl>
          </article>
        );
      })}
    </div>
  );
}
