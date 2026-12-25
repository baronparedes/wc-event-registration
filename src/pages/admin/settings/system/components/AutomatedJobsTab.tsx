import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Send } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { Button, ConfirmDialog, SectionCard, Spinner } from '@/components/ui';
import { useUpdateAppSettingMutation } from '@/hooks/domain/app-settings';
import { useRbacRolesQuery } from '@/hooks/domain/auth';
import { useSendUpcomingSundayForecastMutation } from '@/hooks/domain/hub-calendar';
import {
  type AppSettingsMap,
  type UpcomingSundayForecastConfigSetting,
  type WeeklyDebriefConfigSetting,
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

interface AutomatedJobsTabProps {
  settings: AppSettingsMap;
}

export function AutomatedJobsTab({ settings }: AutomatedJobsTabProps) {
  const updateDebriefMutation = useUpdateAppSettingMutation();
  const updateForecastMutation = useUpdateAppSettingMutation();
  const sendForecastMutation = useSendUpcomingSundayForecastMutation();
  const { data: rbacRoles } = useRbacRolesQuery();
  const roleCategories = buildBroadcastRoleCategories(
    rbacRoles?.map((role) => ({ value: role.key, label: role.label })),
  );
  const [isConfirmSendOpen, setIsConfirmSendOpen] = useState(false);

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

  const selectedDebriefRoles =
    useWatch({ control: debriefForm.control, name: 'recipient_roles' }) ?? [];
  const selectedForecastRoles =
    useWatch({ control: forecastForm.control, name: 'recipient_roles' }) ?? [];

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

  const savedForecastRoles = settings.upcoming_sunday_forecast_config.recipient_roles;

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
    </div>
  );
}
