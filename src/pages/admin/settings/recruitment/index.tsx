import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import { Button, Spinner, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useRecruitmentSettingsQuery,
  useUpdateRecruitmentSettingsMutation,
} from '@/hooks/domain/recruitment';
import {
  DEFAULT_EVALUATION_TEMPLATES,
  DEFAULT_INTERVIEW_TEMPLATE,
  DEFAULT_REACTIVATION_RULES,
  RECRUITMENT_CATEGORIES,
  type RecruitmentSettingsInput,
  recruitmentSettingsSchema,
  resolveEvaluationTemplates,
  resolveInterviewTemplate,
  resolveReactivationRules,
} from '@/lib/domain/recruitment';
import {
  RECRUITMENT_APPLICANT_ATTESTATION,
  RECRUITMENT_APPLICANT_ATTESTATION_CONFIRMATION,
  RECRUITMENT_PRIVACY_WAIVER_NOTICE,
  RECRUITMENT_ROLE_OVERVIEW_INTRO,
  RECRUITMENT_ROLE_RESPONSIBILITIES,
} from '@/pages/recruitment/apply/copy';

import {
  EndorsementQuestionsTab,
  EvaluationTemplatesTab,
  GeneralSettingsTab,
  InterviewTemplateTab,
  RolesAndCopyTab,
  SurveyQuestionsTab,
} from './components';

type SettingsTab = 'general' | 'roles_copy' | 'survey' | 'interview' | 'evaluation' | 'endorsement';

const TAB_OPTIONS: readonly { value: SettingsTab; label: string }[] = [
  { value: 'general', label: 'General & Status' },
  { value: 'roles_copy', label: 'Roles & Applicant Copy' },
  { value: 'survey', label: 'Doctrinal Survey Questions' },
  { value: 'interview', label: 'Interview Form' },
  { value: 'evaluation', label: 'Evaluation Forms' },
  { value: 'endorsement', label: 'DGroup Endorsement Prompts' },
];

export function AdminRecruitmentSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const { data: settings, isLoading, isError, error } = useRecruitmentSettingsQuery();
  const updateMutation = useUpdateRecruitmentSettingsMutation();

  const form = useForm<RecruitmentSettingsInput>({
    resolver: zodResolver(recruitmentSettingsSchema),
    values: settings
      ? {
          is_recruitment_open: settings.is_recruitment_open,
          eligibility_rules: settings.eligibility_rules,
          reactivation_rules: resolveReactivationRules(settings.reactivation_rules),
          vmt_registration_url: settings.vmt_registration_url,
          orientation_instructions: settings.orientation_instructions,
          survey_questions: settings.survey_questions,
          endorsement_questions: settings.endorsement_questions,
          categories: settings.categories ?? [...RECRUITMENT_CATEGORIES],
          role_overview_intro: settings.role_overview_intro ?? RECRUITMENT_ROLE_OVERVIEW_INTRO,
          role_responsibilities: settings.role_responsibilities ?? {
            ...RECRUITMENT_ROLE_RESPONSIBILITIES,
          },
          privacy_waiver_notice:
            settings.privacy_waiver_notice ?? RECRUITMENT_PRIVACY_WAIVER_NOTICE,
          applicant_attestation: settings.applicant_attestation ?? [
            ...RECRUITMENT_APPLICANT_ATTESTATION,
          ],
          applicant_attestation_confirmation:
            settings.applicant_attestation_confirmation ??
            RECRUITMENT_APPLICANT_ATTESTATION_CONFIRMATION,
          interview_template: resolveInterviewTemplate(settings.interview_template),
          evaluation_templates: resolveEvaluationTemplates(settings.evaluation_templates),
        }
      : undefined,
    defaultValues: {
      is_recruitment_open: true,
      eligibility_rules: {
        min_age: 18,
        max_age: 45,
        min_dgroup_months: 6,
        requires_glc1_completed: true,
      },
      reactivation_rules: { ...DEFAULT_REACTIVATION_RULES },
      vmt_registration_url: '',
      orientation_instructions: '',
      survey_questions: [],
      endorsement_questions: [],
      categories: [...RECRUITMENT_CATEGORIES],
      role_overview_intro: RECRUITMENT_ROLE_OVERVIEW_INTRO,
      role_responsibilities: { ...RECRUITMENT_ROLE_RESPONSIBILITIES },
      privacy_waiver_notice: RECRUITMENT_PRIVACY_WAIVER_NOTICE,
      applicant_attestation: [...RECRUITMENT_APPLICANT_ATTESTATION],
      applicant_attestation_confirmation: RECRUITMENT_APPLICANT_ATTESTATION_CONFIRMATION,
      interview_template: DEFAULT_INTERVIEW_TEMPLATE,
      evaluation_templates: DEFAULT_EVALUATION_TEMPLATES,
    },
  });

  const {
    control,
    register,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = form;

  const isRecruitmentOpen = useWatch({
    control,
    name: 'is_recruitment_open',
  });

  const onSubmit = (values: RecruitmentSettingsInput) => {
    updateMutation.mutate(values, {
      onSuccess: () => {
        toast.success('Recruitment settings saved successfully');
        reset(values);
      },
      onError: (err) => {
        toast.error(err.message || 'Failed to save recruitment settings');
      },
    });
  };

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        title="Volunteer Recruitment Settings"
        description="Configure recruitment intake status, eligibility rules, biblical survey statements, and DGroup Leader attestation prompts."
        breadcrumbs={[
          { label: 'Settings', to: ROUTE_PATHS.adminSettings },
          { label: 'Recruitment Settings' },
        ]}
        actions={
          <Button
            type="button"
            onClick={handleSubmit(onSubmit)}
            disabled={!isDirty || updateMutation.isPending}
            className="w-full sm:w-auto"
          >
            {updateMutation.isPending ? (
              <>
                <Spinner size="sm" className="mr-2" aria-hidden="true" />
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" aria-hidden="true" />
                Save Settings
              </>
            )}
          </Button>
        }
      />

      <AdminBaseNavigation />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as SettingsTab)}
        className="print:hidden"
      >
        <TabsList>
          {TAB_OPTIONS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <AdminPageShell.Content>
        {(() => {
          if (isLoading) {
            return (
              <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-border bg-surface">
                <Spinner size="lg" />
              </div>
            );
          }
          if (isError) {
            return (
              <div className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-center text-sm text-danger">
                {error instanceof Error ? error.message : 'Failed to load recruitment settings.'}
              </div>
            );
          }
          return (
            <form onSubmit={handleSubmit(onSubmit)}>
              {activeTab === 'general' && (
                <GeneralSettingsTab
                  control={control}
                  register={register}
                  errors={errors}
                  isRecruitmentOpen={isRecruitmentOpen}
                />
              )}
              {activeTab === 'roles_copy' && (
                <RolesAndCopyTab
                  control={control}
                  register={register}
                  setValue={setValue}
                  errors={errors}
                />
              )}
              {activeTab === 'survey' && (
                <SurveyQuestionsTab control={control} register={register} errors={errors} />
              )}
              {activeTab === 'interview' && (
                <InterviewTemplateTab
                  control={control}
                  register={register}
                  setValue={setValue}
                  errors={errors}
                />
              )}
              {activeTab === 'evaluation' && (
                <EvaluationTemplatesTab control={control} setValue={setValue} />
              )}
              {activeTab === 'endorsement' && (
                <EndorsementQuestionsTab control={control} register={register} errors={errors} />
              )}
            </form>
          );
        })()}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
