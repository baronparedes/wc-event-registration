import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Send } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { Button, ConfirmDialog, SectionCard, Spinner } from '@/components/ui';
import { useUpdateAppSettingMutation } from '@/hooks/domain/app-settings';
import { useRbacRolesQuery } from '@/hooks/domain/auth';
import {
  useSendUpcomingRecruitmentRemindersMutation,
  useSendUpcomingSundayForecastMutation,
} from '@/hooks/domain/hub-calendar';
import {
  type AppSettingsMap,
  type UpcomingRecruitmentRemindersConfigSetting,
  type UpcomingSundayForecastConfigSetting,
  type WeeklyDebriefConfigSetting,
  upcomingRecruitmentRemindersConfigSchema,
  upcomingSundayForecastConfigSchema,
  weeklyDebriefConfigSchema,
} from '@/lib/domain/app-settings';
import { buildBroadcastRoleCategories } from '@/pages/admin/settings/notifications/constants';

function formatForecastSentMessage(
  sundayDate: string,
  emailDeliveries: number,
  pushDeliveries: number,
): string {
  const emailLabel = emailDeliveries === 1 ? 'email' : 'emails';
  return `Forecast sent for ${sundayDate} (${emailDeliveries} ${emailLabel}, ${pushDeliveries} push)`;
}

function formatRecruitmentRemindersSentMessage(
  sundayDate: string,
  totalActivities: number,
  emailDeliveries: number,
  pushDeliveries: number,
): string {
  const sessionLabel = totalActivities === 1 ? 'session' : 'sessions';
  const emailLabel = emailDeliveries === 1 ? 'email' : 'emails';
  return `Recruitment reminders sent for ${sundayDate} (${totalActivities} ${sessionLabel}, ${emailDeliveries} ${emailLabel}, ${pushDeliveries} push)`;
}

interface AutomatedJobsTabProps {
  settings: AppSettingsMap;
}

export function AutomatedJobsTab({ settings }: AutomatedJobsTabProps) {
  const updateDebriefMutation = useUpdateAppSettingMutation();
  const updateForecastMutation = useUpdateAppSettingMutation();
  const updateRecruitmentRemindersMutation = useUpdateAppSettingMutation();
  const sendForecastMutation = useSendUpcomingSundayForecastMutation();
  const sendRecruitmentRemindersMutation = useSendUpcomingRecruitmentRemindersMutation();
  const { data: rbacRoles } = useRbacRolesQuery();
  const roleCategories = buildBroadcastRoleCategories(
    rbacRoles?.map((role) => ({ value: role.key, label: role.label })),
  );
  const [isConfirmSendOpen, setIsConfirmSendOpen] = useState(false);
  const [isConfirmSendRecruitmentOpen, setIsConfirmSendRecruitmentOpen] = useState(false);

  const debriefForm = useForm<WeeklyDebriefConfigSetting>({
    resolver: zodResolver(weeklyDebriefConfigSchema),
    defaultValues: {
      recipient_roles: settings.weekly_debrief_config.recipient_roles,
    },
  });

  const forecastForm = useForm<UpcomingSundayForecastConfigSetting>({
    resolver: zodResolver(upcomingSundayForecastConfigSchema),
    defaultValues: {
      recipient_roles: settings.upcoming_sunday_forecast_config.recipient_roles,
    },
  });

  const recruitmentRemindersForm = useForm<UpcomingRecruitmentRemindersConfigSetting>({
    resolver: zodResolver(upcomingRecruitmentRemindersConfigSchema),
    defaultValues: {
      enabled: settings.upcoming_recruitment_reminders_config.enabled,
      recipient_roles: settings.upcoming_recruitment_reminders_config.recipient_roles,
    },
  });

  const selectedDebriefRoles =
    useWatch({ control: debriefForm.control, name: 'recipient_roles' }) ?? [];
  const selectedForecastRoles =
    useWatch({ control: forecastForm.control, name: 'recipient_roles' }) ?? [];
  const isRecruitmentRemindersEnabled =
    useWatch({ control: recruitmentRemindersForm.control, name: 'enabled' }) ?? true;
  const selectedRecruitmentDigestRoles =
    useWatch({ control: recruitmentRemindersForm.control, name: 'recipient_roles' }) ?? [];

  const toggleDebriefRole = (roleValue: string) => {
    const exists = selectedDebriefRoles.includes(roleValue);
    const next = exists
      ? selectedDebriefRoles.filter((role) => role !== roleValue)
      : [...selectedDebriefRoles, roleValue];
    debriefForm.setValue('recipient_roles', next, { shouldDirty: true, shouldValidate: true });
  };

  const toggleForecastRole = (roleValue: string) => {
    const exists = selectedForecastRoles.includes(roleValue);
    const next = exists
      ? selectedForecastRoles.filter((role) => role !== roleValue)
      : [...selectedForecastRoles, roleValue];
    forecastForm.setValue('recipient_roles', next, { shouldDirty: true, shouldValidate: true });
  };

  const toggleRecruitmentDigestRole = (roleValue: string) => {
    const exists = selectedRecruitmentDigestRoles.includes(roleValue);
    const next = exists
      ? selectedRecruitmentDigestRoles.filter((role) => role !== roleValue)
      : [...selectedRecruitmentDigestRoles, roleValue];
    recruitmentRemindersForm.setValue('recipient_roles', next, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const onSubmitDebrief = async (values: WeeklyDebriefConfigSetting) => {
    try {
      await updateDebriefMutation.mutateAsync({
        key: 'weekly_debrief_config',
        value: values,
      });
      toast.success('Weekly Sunday debrief recipients saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save automated job settings');
    }
  };

  const onSubmitForecast = async (values: UpcomingSundayForecastConfigSetting) => {
    try {
      await updateForecastMutation.mutateAsync({
        key: 'upcoming_sunday_forecast_config',
        value: values,
      });
      toast.success('Upcoming Sunday forecast recipients saved');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to save forecast recipient settings',
      );
    }
  };

  const handleSendForecastNow = async () => {
    try {
      const result = await sendForecastMutation.mutateAsync({});
      setIsConfirmSendOpen(false);
      toast.success(
        formatForecastSentMessage(
          result.forecast.sundayDate,
          result.emailDeliveries,
          result.pushDeliveries,
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to send upcoming Sunday forecast notification',
      );
    }
  };

  const onSubmitRecruitmentReminders = async (
    values: UpcomingRecruitmentRemindersConfigSetting,
  ) => {
    try {
      await updateRecruitmentRemindersMutation.mutateAsync({
        key: 'upcoming_recruitment_reminders_config',
        value: values,
      });
      toast.success('Upcoming recruitment reminder settings saved');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Failed to save upcoming recruitment reminder settings',
      );
    }
  };

  const handleSendRecruitmentRemindersNow = async () => {
    try {
      const result = await sendRecruitmentRemindersMutation.mutateAsync({ force: true });
      setIsConfirmSendRecruitmentOpen(false);
      if (result.skipped) {
        toast.info(`No upcoming scheduled recruitment sessions found for ${result.sundayDate}.`);
        return;
      }
      toast.success(
        formatRecruitmentRemindersSentMessage(
          result.sundayDate,
          result.totalActivities,
          result.emailDeliveries,
          result.pushDeliveries,
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to send upcoming recruitment reminders',
      );
    }
  };

  const savedForecastRoles = settings.upcoming_sunday_forecast_config.recipient_roles;
  const savedRecruitmentDigestRoles =
    settings.upcoming_recruitment_reminders_config.recipient_roles;

  return (
    <div className="space-y-6">
      <form onSubmit={debriefForm.handleSubmit(onSubmitDebrief)}>
        <SectionCard
          title="Weekly Sunday Executive Debrief Recipients"
          subtitle="Choose which admin or ministry roles receive automated Monday morning Sunday Executive Debrief notifications and emails."
          headerAction={
            <Button
              type="submit"
              size="sm"
              disabled={!debriefForm.formState.isDirty || updateDebriefMutation.isPending}
            >
              {updateDebriefMutation.isPending ? (
                <>
                  <Spinner size="sm" className="mr-1.5" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Save Changes
                </>
              )}
            </Button>
          }
        >
          <div className="space-y-5">
            {debriefForm.formState.errors.recipient_roles?.message && (
              <p className="text-xs text-danger">
                {debriefForm.formState.errors.recipient_roles.message}
              </p>
            )}
            {roleCategories.map((category) => (
              <div key={category.title} className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {category.title}
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {category.items.map((item) => {
                    const isChecked = selectedDebriefRoles.includes(item.value);
                    return (
                      <label
                        key={item.value}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-sm text-text transition-colors hover:bg-surface-hover"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                          checked={isChecked}
                          onChange={() => toggleDebriefRole(item.value)}
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </form>

      <form onSubmit={forecastForm.handleSubmit(onSubmitForecast)}>
        <SectionCard
          title="Upcoming Sunday Schedule & Forecast Recipients"
          subtitle="Choose which admin or ministry roles receive the automated Friday 9:00 AM schedule, staffing forecast, and AI prep summary across in-app, push, and email."
          headerAction={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="primaryOutline"
                disabled={sendForecastMutation.isPending}
                onClick={() => setIsConfirmSendOpen(true)}
              >
                <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Send Forecast Now
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!forecastForm.formState.isDirty || updateForecastMutation.isPending}
              >
                {updateForecastMutation.isPending ? (
                  <>
                    <Spinner size="sm" className="mr-1.5" aria-hidden="true" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          }
        >
          <div className="space-y-5">
            {forecastForm.formState.errors.recipient_roles?.message && (
              <p className="text-xs text-danger">
                {forecastForm.formState.errors.recipient_roles.message}
              </p>
            )}
            {roleCategories.map((category) => (
              <div key={category.title} className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {category.title}
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {category.items.map((item) => {
                    const isChecked = selectedForecastRoles.includes(item.value);
                    return (
                      <label
                        key={item.value}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-sm text-text transition-colors hover:bg-surface-hover"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                          checked={isChecked}
                          onChange={() => toggleForecastRole(item.value)}
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </form>

      <form onSubmit={recruitmentRemindersForm.handleSubmit(onSubmitRecruitmentReminders)}>
        <SectionCard
          title="Upcoming Recruitment Activities Reminders"
          subtitle="Send automated Friday 9:00 AM reminders for upcoming Sunday recruitment sessions (Steps 2–6) to applicants, assigned coaches, and configured digest roles across in-app, push, and email."
          headerAction={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="primaryOutline"
                disabled={sendRecruitmentRemindersMutation.isPending}
                onClick={() => setIsConfirmSendRecruitmentOpen(true)}
              >
                <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Send Reminders Now
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={
                  !recruitmentRemindersForm.formState.isDirty ||
                  updateRecruitmentRemindersMutation.isPending
                }
              >
                {updateRecruitmentRemindersMutation.isPending ? (
                  <>
                    <Spinner size="sm" className="mr-1.5" aria-hidden="true" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          }
        >
          <div className="space-y-5">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle px-3.5 py-3">
              <div>
                <p className="text-sm font-medium text-text">
                  Enable automated Friday 9:00 AM reminders
                </p>
                <p className="text-xs text-muted">
                  Skips automatically when there are no scheduled recruitment activities for the
                  upcoming Sunday.
                </p>
              </div>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                checked={isRecruitmentRemindersEnabled}
                onChange={(e) =>
                  recruitmentRemindersForm.setValue('enabled', e.target.checked, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
            </label>

            {recruitmentRemindersForm.formState.errors.recipient_roles?.message && (
              <p className="text-xs text-danger">
                {recruitmentRemindersForm.formState.errors.recipient_roles.message}
              </p>
            )}

            <div className="space-y-4">
              <p className="text-xs font-medium text-muted">
                Admin digest recipient roles (applicants and assigned coaches are always notified
                for their own sessions):
              </p>
              {roleCategories.map((category) => (
                <div key={category.title} className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {category.title}
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {category.items.map((item) => {
                      const isChecked = selectedRecruitmentDigestRoles.includes(item.value);
                      return (
                        <label
                          key={item.value}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-sm text-text transition-colors hover:bg-surface-hover"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                            checked={isChecked}
                            onChange={() => toggleRecruitmentDigestRole(item.value)}
                          />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>
      </form>

      <ConfirmDialog
        isOpen={isConfirmSendOpen}
        title="Send Upcoming Sunday Forecast?"
        description={`This will compute the upcoming Sunday schedule forecast and AI prep summary and notify configured roles (${savedForecastRoles.join(', ')}) via in-app notification, web push, and email.`}
        confirmLabel="Send Forecast"
        confirmLoadingLabel="Sending..."
        isPending={sendForecastMutation.isPending}
        onConfirm={handleSendForecastNow}
        onCancel={() => setIsConfirmSendOpen(false)}
      />

      <ConfirmDialog
        isOpen={isConfirmSendRecruitmentOpen}
        title="Send Upcoming Recruitment Reminders?"
        description={`This will send email, in-app, and push reminders for upcoming Sunday scheduled recruitment sessions to applicants, assigned coaches, and configured digest roles (${savedRecruitmentDigestRoles.join(', ')}).`}
        confirmLabel="Send Reminders"
        confirmLoadingLabel="Sending..."
        isPending={sendRecruitmentRemindersMutation.isPending}
        onConfirm={handleSendRecruitmentRemindersNow}
        onCancel={() => setIsConfirmSendRecruitmentOpen(false)}
      />
    </div>
  );
}
