export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type AppSettingRow = {
  deleted_at: string | null;
  description: string;
  is_public: boolean;
  key: string;
  updated_at: string;
  updated_by: string | null;
  value: Json;
};

type RecruitmentApplicationRow = {
  access_token: string;
  applicant_attested_at: string;
  application_history: Json;
  application_type: string;
  assigned_rfid_member_id: string | null;
  auth_user_id: string | null;
  avatar_object_key: string | null;
  ccf_vmt_date: string | null;
  ccf_vmt_id: string | null;
  confirmed_role: string | null;
  created_at: string;
  current_step: number;
  date_of_birth: string;
  deployed_at: string | null;
  desired_role: string;
  dgroup_approval_id: string | null;
  dgroup_info: Json;
  email: string;
  emergency_contact: Json;
  first_name: string;
  full_name: string;
  gender: string;
  id: string;
  last_name: string;
  life_stage: string;
  middle_name: string | null;
  nickname: string;
  personal_details: Json;
  phone: string;
  promoted_user_id: string | null;
  reactivating_user_id: string | null;
  service_commitments: Json;
  source_member_role: string | null;
  spiritual_background: Json;
  status: string;
  survey_answers: Json;
  survey_score: number;
  survey_total: number;
  updated_at: string;
  vmt_registered: boolean;
  vmt_registered_at: string | null;
  vmt_verified_by: string | null;
};

type RecruitmentPipelineTransactionRow = {
  applicant_visible_notes: string | null;
  application_id: string;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  attempt_number: number;
  completed_at: string | null;
  created_at: string;
  created_by_user_id: string | null;
  from_step: number | null;
  id: string;
  notes: string | null;
  rubric_data: Json;
  scheduled_at: string | null;
  status: string;
  step_key: string;
  step_number: number;
  to_step: number | null;
  transaction_type: string;
};

type RecruitmentStepNoteRow = {
  application_id: string;
  attempt_number: number;
  author_id: string | null;
  author_name: string;
  author_role: string | null;
  avatar_object_key: string | null;
  content: string;
  created_at: string;
  id: string;
  step_number: number;
  transaction_id: string | null;
};

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_access_events: {
        Row: {
          app_slug: string;
          auth_user_id: string | null;
          created_at: string;
          event: string;
          id: string;
          metadata: Json;
          reason: string | null;
          request_id: string | null;
          result: string;
          user_id: string | null;
        };
        Insert: {
          app_slug: string;
          auth_user_id?: string | null;
          created_at?: string;
          event: string;
          id?: string;
          metadata?: Json;
          reason?: string | null;
          request_id?: string | null;
          result: string;
          user_id?: string | null;
        };
        Update: {
          app_slug?: string;
          auth_user_id?: string | null;
          created_at?: string;
          event?: string;
          id?: string;
          metadata?: Json;
          reason?: string | null;
          request_id?: string | null;
          result?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      app_access_grants: {
        Row: {
          app_slug: string;
          created_at: string;
          enabled: boolean;
          expires_at: string | null;
          expiry_notified_at: string | null;
          id: string;
          roles: string[];
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        Insert: {
          app_slug: string;
          created_at?: string;
          enabled?: boolean;
          expires_at?: string | null;
          expiry_notified_at?: string | null;
          id?: string;
          roles?: string[];
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          app_slug?: string;
          created_at?: string;
          enabled?: boolean;
          expires_at?: string | null;
          expiry_notified_at?: string | null;
          id?: string;
          roles?: string[];
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      app_auth_codes: {
        Row: {
          app_slug: string;
          auth_user_id: string;
          code_hash: string;
          consumed_at: string | null;
          created_at: string;
          expires_at: string;
          redirect_uri: string;
        };
        Insert: {
          app_slug: string;
          auth_user_id: string;
          code_hash: string;
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          redirect_uri: string;
        };
        Update: {
          app_slug?: string;
          auth_user_id?: string;
          code_hash?: string;
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          redirect_uri?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: AppSettingRow;
        Insert: Pick<AppSettingRow, 'key' | 'value'> &
          Partial<Omit<AppSettingRow, 'key' | 'value'>>;
        Update: Partial<AppSettingRow>;
        Relationships: [];
      };
      app_user_links: {
        Row: {
          app_slug: string;
          auth_user_id: string;
          first_linked_at: string;
          last_exchanged_at: string;
        };
        Insert: {
          app_slug: string;
          auth_user_id: string;
          first_linked_at?: string;
          last_exchanged_at?: string;
        };
        Update: {
          app_slug?: string;
          auth_user_id?: string;
          first_linked_at?: string;
          last_exchanged_at?: string;
        };
        Relationships: [];
      };
      connected_app_keys: {
        Row: {
          app_slug: string;
          created_at: string;
          created_by: string | null;
          id: string;
          key_hash: string;
          key_prefix: string;
          label: string;
          last_used_at: string | null;
          revoked_at: string | null;
        };
        Insert: {
          app_slug: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          key_hash: string;
          key_prefix: string;
          label?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          app_slug?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          key_hash?: string;
          key_prefix?: string;
          label?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      connected_apps: {
        Row: {
          allowed_roles: string[];
          created_at: string;
          description: string;
          icon_url: string | null;
          is_active: boolean;
          launch_url: string | null;
          name: string;
          redirect_urls: string[];
          slug: string;
          updated_at: string;
          webhook_secret_vault_name: string | null;
          webhook_url: string | null;
        };
        Insert: {
          allowed_roles?: string[];
          created_at?: string;
          description?: string;
          icon_url?: string | null;
          is_active?: boolean;
          launch_url?: string | null;
          name: string;
          redirect_urls?: string[];
          slug: string;
          updated_at?: string;
          webhook_secret_vault_name?: string | null;
          webhook_url?: string | null;
        };
        Update: {
          allowed_roles?: string[];
          created_at?: string;
          description?: string;
          icon_url?: string | null;
          is_active?: boolean;
          launch_url?: string | null;
          name?: string;
          redirect_urls?: string[];
          slug?: string;
          updated_at?: string;
          webhook_secret_vault_name?: string | null;
          webhook_url?: string | null;
        };
        Relationships: [];
      };
      recruitment_applications: {
        Row: RecruitmentApplicationRow;
        Insert: Pick<
          RecruitmentApplicationRow,
          | 'email'
          | 'first_name'
          | 'last_name'
          | 'full_name'
          | 'nickname'
          | 'phone'
          | 'date_of_birth'
          | 'gender'
          | 'life_stage'
          | 'desired_role'
        > &
          Partial<
            Omit<
              RecruitmentApplicationRow,
              | 'email'
              | 'first_name'
              | 'last_name'
              | 'full_name'
              | 'nickname'
              | 'phone'
              | 'date_of_birth'
              | 'gender'
              | 'life_stage'
              | 'desired_role'
            >
          >;
        Update: Partial<RecruitmentApplicationRow>;
        Relationships: [
          {
            foreignKeyName: 'recruitment_applications_auth_user_id_fkey';
            columns: ['auth_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recruitment_applications_dgroup_approval_id_fkey';
            columns: ['dgroup_approval_id'];
            isOneToOne: false;
            referencedRelation: 'approval_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recruitment_applications_promoted_user_id_fkey';
            columns: ['promoted_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      recruitment_pipeline_transactions: {
        Row: RecruitmentPipelineTransactionRow;
        Insert: Pick<
          RecruitmentPipelineTransactionRow,
          'application_id' | 'step_number' | 'step_key' | 'transaction_type'
        > &
          Partial<
            Omit<
              RecruitmentPipelineTransactionRow,
              'application_id' | 'step_number' | 'step_key' | 'transaction_type'
            >
          >;
        Update: Partial<RecruitmentPipelineTransactionRow>;
        Relationships: [
          {
            foreignKeyName: 'recruitment_pipeline_transactions_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_applications';
            referencedColumns: ['id'];
          },
        ];
      };
      recruitment_step_notes: {
        Row: RecruitmentStepNoteRow;
        Insert: Pick<RecruitmentStepNoteRow, 'application_id' | 'step_number' | 'content'> &
          Partial<Omit<RecruitmentStepNoteRow, 'application_id' | 'step_number' | 'content'>>;
        Update: Partial<RecruitmentStepNoteRow>;
        Relationships: [
          {
            foreignKeyName: 'recruitment_step_notes_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_applications';
            referencedColumns: ['id'];
          },
        ];
      };
      recruitment_agent_proposals: {
        Row: {
          action_type: string;
          application_id: string | null;
          category: string;
          created_at: string;
          dedupe_key: string;
          edited_payload: Json | null;
          execution_error: string | null;
          execution_result: Json | null;
          id: string;
          priority: string;
          proposed_payload: Json;
          rationale: string;
          required_permission: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          run_id: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          action_type: string;
          application_id?: string | null;
          category: string;
          created_at?: string;
          dedupe_key: string;
          edited_payload?: Json | null;
          execution_error?: string | null;
          execution_result?: Json | null;
          id?: string;
          priority?: string;
          proposed_payload?: Json;
          rationale: string;
          required_permission?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          run_id: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          action_type?: string;
          application_id?: string | null;
          category?: string;
          created_at?: string;
          dedupe_key?: string;
          edited_payload?: Json | null;
          execution_error?: string | null;
          execution_result?: Json | null;
          id?: string;
          priority?: string;
          proposed_payload?: Json;
          rationale?: string;
          required_permission?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          run_id?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recruitment_agent_proposals_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_applications';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recruitment_agent_proposals_run_id_fkey';
            columns: ['run_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_agent_runs';
            referencedColumns: ['id'];
          },
        ];
      };
      recruitment_agent_runs: {
        Row: {
          applicants_scanned: number;
          completed_at: string | null;
          created_at: string;
          error_message: string | null;
          executive_summary: string | null;
          id: string;
          model_name: string | null;
          proposals_created: number;
          scope_filters: Json;
          status: string;
          trigger_source: string;
          triggered_by: string | null;
        };
        Insert: {
          applicants_scanned?: number;
          completed_at?: string | null;
          created_at?: string;
          error_message?: string | null;
          executive_summary?: string | null;
          id?: string;
          model_name?: string | null;
          proposals_created?: number;
          scope_filters?: Json;
          status?: string;
          trigger_source: string;
          triggered_by?: string | null;
        };
        Update: {
          applicants_scanned?: number;
          completed_at?: string | null;
          created_at?: string;
          error_message?: string | null;
          executive_summary?: string | null;
          id?: string;
          model_name?: string | null;
          proposals_created?: number;
          scope_filters?: Json;
          status?: string;
          trigger_source?: string;
          triggered_by?: string | null;
        };
        Relationships: [];
      };
      recruitment_ai_briefs: {
        Row: {
          application_id: string;
          brief_data: Json;
          generated_at: string;
          generated_by: string | null;
          id: string;
          mode: string;
          source_hash: string;
          updated_at: string;
        };
        Insert: {
          application_id: string;
          brief_data: Json;
          generated_at?: string;
          generated_by?: string | null;
          id?: string;
          mode: string;
          source_hash: string;
          updated_at?: string;
        };
        Update: {
          application_id?: string;
          brief_data?: Json;
          generated_at?: string;
          generated_by?: string | null;
          id?: string;
          mode?: string;
          source_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recruitment_ai_briefs_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_applications';
            referencedColumns: ['id'];
          },
        ];
      };
      recruitment_evaluation_sheets: {
        Row: {
          application_id: string;
          attempt_number: number;
          comments: string | null;
          computed_rating: number | null;
          computed_recommendation: string | null;
          created_at: string;
          criterion_ratings: Json;
          evaluation_date: string | null;
          evaluator_name: string;
          evaluator_user_id: string | null;
          id: string;
          metadata_responses: Json;
          rated_items_count: number;
          recommendation: string | null;
          role: string;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          template_snapshot: Json | null;
          total_score: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          application_id: string;
          attempt_number?: number;
          comments?: string | null;
          computed_rating?: number | null;
          computed_recommendation?: string | null;
          created_at?: string;
          criterion_ratings?: Json;
          evaluation_date?: string | null;
          evaluator_name?: string;
          evaluator_user_id?: string | null;
          id?: string;
          metadata_responses?: Json;
          rated_items_count?: number;
          recommendation?: string | null;
          role: string;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          template_snapshot?: Json | null;
          total_score?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          application_id?: string;
          attempt_number?: number;
          comments?: string | null;
          computed_rating?: number | null;
          computed_recommendation?: string | null;
          created_at?: string;
          criterion_ratings?: Json;
          evaluation_date?: string | null;
          evaluator_name?: string;
          evaluator_user_id?: string | null;
          id?: string;
          metadata_responses?: Json;
          rated_items_count?: number;
          recommendation?: string | null;
          role?: string;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          template_snapshot?: Json | null;
          total_score?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recruitment_evaluation_sheets_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_applications';
            referencedColumns: ['id'];
          },
        ];
      };
      recruitment_interview_sheets: {
        Row: {
          application_id: string;
          attempt_number: number;
          checklist_responses: Json;
          created_at: string;
          id: string;
          interview_date: string | null;
          interviewer_name: string;
          interviewer_user_id: string | null;
          overall_remarks: string | null;
          question_responses: Json;
          recommendation: string | null;
          show_role_specific_sections: boolean;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          template_snapshot: Json | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          application_id: string;
          attempt_number?: number;
          checklist_responses?: Json;
          created_at?: string;
          id?: string;
          interview_date?: string | null;
          interviewer_name?: string;
          interviewer_user_id?: string | null;
          overall_remarks?: string | null;
          question_responses?: Json;
          recommendation?: string | null;
          show_role_specific_sections?: boolean;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          template_snapshot?: Json | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          application_id?: string;
          attempt_number?: number;
          checklist_responses?: Json;
          created_at?: string;
          id?: string;
          interview_date?: string | null;
          interviewer_name?: string;
          interviewer_user_id?: string | null;
          overall_remarks?: string | null;
          question_responses?: Json;
          recommendation?: string | null;
          show_role_specific_sections?: boolean;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          template_snapshot?: Json | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recruitment_interview_sheets_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'recruitment_applications';
            referencedColumns: ['id'];
          },
        ];
      };
      approval_requests: {
        Row: {
          access_token: string;
          assigned_to_email: string | null;
          assigned_to_role: string | null;
          assigned_to_user_id: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by_email: string | null;
          decided_by_user_id: string | null;
          decision_notes: string | null;
          entity_id: string;
          entity_type: Database['public']['Enums']['approval_entity_type'];
          id: string;
          metadata: Json;
          requester_email: string | null;
          requester_name: string;
          requester_user_id: string | null;
          status: Database['public']['Enums']['approval_status'];
          summary: string | null;
          title: string;
          token_expires_at: string;
          token_used_at: string | null;
          updated_at: string;
        };
        Insert: {
          access_token?: string;
          assigned_to_email?: string | null;
          assigned_to_role?: string | null;
          assigned_to_user_id?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by_email?: string | null;
          decided_by_user_id?: string | null;
          decision_notes?: string | null;
          entity_id: string;
          entity_type: Database['public']['Enums']['approval_entity_type'];
          id?: string;
          metadata?: Json;
          requester_email?: string | null;
          requester_name: string;
          requester_user_id?: string | null;
          status?: Database['public']['Enums']['approval_status'];
          summary?: string | null;
          title: string;
          token_expires_at?: string;
          token_used_at?: string | null;
          updated_at?: string;
        };
        Update: {
          access_token?: string;
          assigned_to_email?: string | null;
          assigned_to_role?: string | null;
          assigned_to_user_id?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by_email?: string | null;
          decided_by_user_id?: string | null;
          decision_notes?: string | null;
          entity_id?: string;
          entity_type?: Database['public']['Enums']['approval_entity_type'];
          id?: string;
          metadata?: Json;
          requester_email?: string | null;
          requester_name?: string;
          requester_user_id?: string | null;
          status?: Database['public']['Enums']['approval_status'];
          summary?: string | null;
          title?: string;
          token_expires_at?: string;
          token_used_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'approval_requests_requester_user_id_fkey';
            columns: ['requester_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approval_requests_assigned_to_user_id_fkey';
            columns: ['assigned_to_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approval_requests_decided_by_user_id_fkey';
            columns: ['decided_by_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          action: string;
          actor_auth_user_id: string | null;
          actor_email: string | null;
          actor_role: string | null;
          admin_id: string | null;
          created_at: string;
          id: string;
          metadata: NonNullable<Json>;
          request_id: string | null;
          resource_id: string | null;
          resource_type: string;
          source: string;
        };
        Insert: {
          action: string;
          actor_auth_user_id?: string | null;
          actor_email?: string | null;
          actor_role?: string | null;
          admin_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          request_id?: string | null;
          resource_id?: string | null;
          resource_type: string;
          source?: string;
        };
        Update: {
          action?: string;
          actor_auth_user_id?: string | null;
          actor_email?: string | null;
          actor_role?: string | null;
          admin_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          request_id?: string | null;
          resource_id?: string | null;
          resource_type?: string;
          source?: string;
        };
        Relationships: [];
      };
      admin_role_permissions: {
        Row: {
          created_at: string;
          permission: string;
          role: string;
        };
        Insert: {
          created_at?: string;
          permission: string;
          role: string;
        };
        Update: {
          created_at?: string;
          permission?: string;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_role_permissions_role_fkey';
            columns: ['role'];
            isOneToOne: false;
            referencedRelation: 'admin_roles';
            referencedColumns: ['key'];
          },
        ];
      };
      admin_roles: {
        Row: {
          created_at: string;
          description: string;
          is_assignable: boolean;
          is_system: boolean;
          key: string;
          label: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          is_assignable?: boolean;
          is_system?: boolean;
          key: string;
          label: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          is_assignable?: boolean;
          is_system?: boolean;
          key?: string;
          label?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      admins: {
        Row: {
          auth_user_id: string;
          created_at: string;
          id: string;
          role: string;
        };
        Insert: {
          auth_user_id: string;
          created_at?: string;
          id?: string;
          role?: string;
        };
        Update: {
          auth_user_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
        };
        Relationships: [];
      };
      app_notification_recipients: {
        Row: {
          created_at: string;
          id: string;
          is_read: boolean;
          notification_id: string;
          read_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_read?: boolean;
          notification_id: string;
          read_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_read?: boolean;
          notification_id?: string;
          read_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'app_notification_recipients_notification_id_fkey';
            columns: ['notification_id'];
            isOneToOne: false;
            referencedRelation: 'app_notifications';
            referencedColumns: ['id'];
          },
        ];
      };
      app_notifications: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          message: string;
          target_role: string | null;
          target_type: string;
          title: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          message: string;
          target_role?: string | null;
          target_type: string;
          title: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          message?: string;
          target_role?: string | null;
          target_type?: string;
          title?: string;
        };
        Relationships: [];
      };
      attendance_answers: {
        Row: {
          answer_number: number | null;
          answer_text: string | null;
          attendance_field_id: string;
          created_at: string;
          id: string;
          registration_id: string;
          updated_at: string;
        };
        Insert: {
          answer_number?: number | null;
          answer_text?: string | null;
          attendance_field_id: string;
          created_at?: string;
          id?: string;
          registration_id: string;
          updated_at?: string;
        };
        Update: {
          answer_number?: number | null;
          answer_text?: string | null;
          attendance_field_id?: string;
          created_at?: string;
          id?: string;
          registration_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_answers_attendance_field_id_fkey';
            columns: ['attendance_field_id'];
            isOneToOne: false;
            referencedRelation: 'attendance_fields';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_answers_registration_id_fkey';
            columns: ['registration_id'];
            isOneToOne: false;
            referencedRelation: 'registrations';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance_check_ins: {
        Row: {
          attendee_kind: Database['public']['Enums']['attendee_kind'];
          created_at: string;
          event_id: string;
          first_checked_in_at: string;
          id: string;
          public_registration_id: string | null;
          registration_id: string | null;
        };
        Insert: {
          attendee_kind: Database['public']['Enums']['attendee_kind'];
          created_at?: string;
          event_id: string;
          first_checked_in_at: string;
          id?: string;
          public_registration_id?: string | null;
          registration_id?: string | null;
        };
        Update: {
          attendee_kind?: Database['public']['Enums']['attendee_kind'];
          created_at?: string;
          event_id?: string;
          first_checked_in_at?: string;
          id?: string;
          public_registration_id?: string | null;
          registration_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_check_ins_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_check_ins_public_registration_id_fkey';
            columns: ['public_registration_id'];
            isOneToOne: false;
            referencedRelation: 'public_registrations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_check_ins_registration_id_fkey';
            columns: ['registration_id'];
            isOneToOne: false;
            referencedRelation: 'registrations';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance_fields: {
        Row: {
          created_at: string;
          display_order: number;
          event_id: string;
          field_key: string;
          field_type: Database['public']['Enums']['attendance_field_type'];
          id: string;
          is_active: boolean;
          is_required: boolean;
          label: string;
          options: NonNullable<Json>;
          updated_at: string;
          validation_rules: NonNullable<Json>;
        };
        Insert: {
          created_at?: string;
          display_order?: number;
          event_id: string;
          field_key: string;
          field_type: Database['public']['Enums']['attendance_field_type'];
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          label: string;
          options?: NonNullable<Json>;
          updated_at?: string;
          validation_rules?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          display_order?: number;
          event_id?: string;
          field_key?: string;
          field_type?: Database['public']['Enums']['attendance_field_type'];
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          label?: string;
          options?: NonNullable<Json>;
          updated_at?: string;
          validation_rules?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_fields_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance_saved_views: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          view_config: NonNullable<Json>;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          view_config: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          view_config?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_saved_views_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance_settings: {
        Row: {
          attendance_enabled: boolean;
          created_at: string;
          enforce_check_in_event_window: boolean;
          event_id: string;
          timeslot_enabled: boolean;
          timeslots: NonNullable<Json>;
          updated_at: string;
        };
        Insert: {
          attendance_enabled?: boolean;
          created_at?: string;
          enforce_check_in_event_window?: boolean;
          event_id: string;
          timeslot_enabled?: boolean;
          timeslots?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          attendance_enabled?: boolean;
          created_at?: string;
          enforce_check_in_event_window?: boolean;
          event_id?: string;
          timeslot_enabled?: boolean;
          timeslots?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_settings_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: true;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance_slot_records: {
        Row: {
          check_in_id: string;
          event_id: string;
          id: string;
          recorded_at: string;
          slot: string;
        };
        Insert: {
          check_in_id: string;
          event_id: string;
          id?: string;
          recorded_at?: string;
          slot: string;
        };
        Update: {
          check_in_id?: string;
          event_id?: string;
          id?: string;
          recorded_at?: string;
          slot?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_slot_records_check_in_id_fkey';
            columns: ['check_in_id'];
            isOneToOne: false;
            referencedRelation: 'attendance_check_ins';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_slot_records_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      email_templates: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          required_variables: NonNullable<Json>;
          resend_template_id: string;
          slug: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          required_variables?: NonNullable<Json>;
          resend_template_id: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          required_variables?: NonNullable<Json>;
          resend_template_id?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_fields: {
        Row: {
          applicability: string;
          created_at: string;
          display_order: number;
          event_id: string;
          field_key: string;
          field_type: Database['public']['Enums']['event_field_type'];
          help_text: string | null;
          id: string;
          is_active: boolean;
          is_required: boolean;
          label: string;
          options: NonNullable<Json>;
          placeholder: string | null;
          updated_at: string;
          validation_rules: NonNullable<Json>;
        };
        Insert: {
          applicability?: string;
          created_at?: string;
          display_order?: number;
          event_id: string;
          field_key: string;
          field_type: Database['public']['Enums']['event_field_type'];
          help_text?: string | null;
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          label: string;
          options?: NonNullable<Json>;
          placeholder?: string | null;
          updated_at?: string;
          validation_rules?: NonNullable<Json>;
        };
        Update: {
          applicability?: string;
          created_at?: string;
          display_order?: number;
          event_id?: string;
          field_key?: string;
          field_type?: Database['public']['Enums']['event_field_type'];
          help_text?: string | null;
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          label?: string;
          options?: NonNullable<Json>;
          placeholder?: string | null;
          updated_at?: string;
          validation_rules?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'event_fields_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      events: {
        Row: {
          allow_public_registrations: boolean;
          cover_image_key: string | null;
          created_at: string;
          created_by_admin_id: string | null;
          description: string | null;
          duplicate_policy: Database['public']['Enums']['duplicate_policy'];
          ends_at: string | null;
          id: string;
          location: string | null;
          metadata: NonNullable<Json>;
          registration_closes_at: string | null;
          registration_mode: Database['public']['Enums']['registration_mode'];
          registration_opens_at: string | null;
          require_id_lookup: boolean;
          slug: string;
          starts_at: string | null;
          status: Database['public']['Enums']['event_status'];
          title: string;
          updated_at: string;
          member_registration_count: number | null;
          public_registration_count: number | null;
        };
        Insert: {
          allow_public_registrations?: boolean;
          cover_image_key?: string | null;
          created_at?: string;
          created_by_admin_id?: string | null;
          description?: string | null;
          duplicate_policy?: Database['public']['Enums']['duplicate_policy'];
          ends_at?: string | null;
          id?: string;
          location?: string | null;
          metadata?: NonNullable<Json>;
          registration_closes_at?: string | null;
          registration_mode?: Database['public']['Enums']['registration_mode'];
          registration_opens_at?: string | null;
          require_id_lookup?: boolean;
          slug: string;
          starts_at?: string | null;
          status?: Database['public']['Enums']['event_status'];
          title: string;
          updated_at?: string;
        };
        Update: {
          allow_public_registrations?: boolean;
          cover_image_key?: string | null;
          created_at?: string;
          created_by_admin_id?: string | null;
          description?: string | null;
          duplicate_policy?: Database['public']['Enums']['duplicate_policy'];
          ends_at?: string | null;
          id?: string;
          location?: string | null;
          metadata?: NonNullable<Json>;
          registration_closes_at?: string | null;
          registration_mode?: Database['public']['Enums']['registration_mode'];
          registration_opens_at?: string | null;
          require_id_lookup?: boolean;
          slug?: string;
          starts_at?: string | null;
          status?: Database['public']['Enums']['event_status'];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'events_created_by_admin_id_fkey';
            columns: ['created_by_admin_id'];
            isOneToOne: false;
            referencedRelation: 'admins';
            referencedColumns: ['id'];
          },
        ];
      };
      form_fields: {
        Row: {
          created_at: string;
          display_order: number;
          field_applicability: string;
          field_key: string;
          field_type: Database['public']['Enums']['event_field_type'];
          form_id: string;
          help_text: string | null;
          id: string;
          is_active: boolean;
          is_required: boolean;
          label: string;
          options: NonNullable<Json>;
          placeholder: string | null;
          updated_at: string;
          validation_rules: NonNullable<Json>;
        };
        Insert: {
          created_at?: string;
          display_order?: number;
          field_applicability?: string;
          field_key: string;
          field_type: Database['public']['Enums']['event_field_type'];
          form_id: string;
          help_text?: string | null;
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          label: string;
          options?: NonNullable<Json>;
          placeholder?: string | null;
          updated_at?: string;
          validation_rules?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          display_order?: number;
          field_applicability?: string;
          field_key?: string;
          field_type?: Database['public']['Enums']['event_field_type'];
          form_id?: string;
          help_text?: string | null;
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          label?: string;
          options?: NonNullable<Json>;
          placeholder?: string | null;
          updated_at?: string;
          validation_rules?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'form_fields_form_id_fkey';
            columns: ['form_id'];
            isOneToOne: false;
            referencedRelation: 'forms';
            referencedColumns: ['id'];
          },
        ];
      };
      form_submission_answers: {
        Row: {
          answer_boolean: boolean | null;
          answer_date: string | null;
          answer_json: Json | null;
          answer_number: number | null;
          answer_text: string | null;
          created_at: string;
          form_field_id: string;
          id: string;
          submission_id: string;
          updated_at: string;
        };
        Insert: {
          answer_boolean?: boolean | null;
          answer_date?: string | null;
          answer_json?: Json | null;
          answer_number?: number | null;
          answer_text?: string | null;
          created_at?: string;
          form_field_id: string;
          id?: string;
          submission_id: string;
          updated_at?: string;
        };
        Update: {
          answer_boolean?: boolean | null;
          answer_date?: string | null;
          answer_json?: Json | null;
          answer_number?: number | null;
          answer_text?: string | null;
          created_at?: string;
          form_field_id?: string;
          id?: string;
          submission_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'form_submission_answers_form_field_id_fkey';
            columns: ['form_field_id'];
            isOneToOne: false;
            referencedRelation: 'form_fields';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'form_submission_answers_submission_id_fkey';
            columns: ['submission_id'];
            isOneToOne: false;
            referencedRelation: 'form_submissions';
            referencedColumns: ['id'];
          },
        ];
      };
      form_submissions: {
        Row: {
          approval_request_id: string | null;
          created_at: string;
          form_id: string;
          id: string;
          idempotency_key: string | null;
          public_registrant_info: Json | null;
          source: string;
          status: string;
          submitted_at: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          approval_request_id?: string | null;
          created_at?: string;
          form_id: string;
          id?: string;
          idempotency_key?: string | null;
          public_registrant_info?: Json | null;
          source?: string;
          status?: string;
          submitted_at?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          approval_request_id?: string | null;
          created_at?: string;
          form_id?: string;
          id?: string;
          idempotency_key?: string | null;
          public_registrant_info?: Json | null;
          source?: string;
          status?: string;
          submitted_at?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'form_submissions_form_id_fkey';
            columns: ['form_id'];
            isOneToOne: false;
            referencedRelation: 'forms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'form_submissions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      forms: {
        Row: {
          audience: string;
          created_at: string;
          created_by_admin_id: string | null;
          description: string | null;
          duplicate_policy: Database['public']['Enums']['duplicate_policy'];
          id: string;
          metadata: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['event_status'];
          submission_closes_at: string | null;
          submission_opens_at: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          audience?: string;
          created_at?: string;
          created_by_admin_id?: string | null;
          description?: string | null;
          duplicate_policy?: Database['public']['Enums']['duplicate_policy'];
          id?: string;
          metadata?: NonNullable<Json>;
          slug: string;
          status?: Database['public']['Enums']['event_status'];
          submission_closes_at?: string | null;
          submission_opens_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          audience?: string;
          created_at?: string;
          created_by_admin_id?: string | null;
          description?: string | null;
          duplicate_policy?: Database['public']['Enums']['duplicate_policy'];
          id?: string;
          metadata?: NonNullable<Json>;
          slug?: string;
          status?: Database['public']['Enums']['event_status'];
          submission_closes_at?: string | null;
          submission_opens_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'forms_created_by_admin_id_fkey';
            columns: ['created_by_admin_id'];
            isOneToOne: false;
            referencedRelation: 'admins';
            referencedColumns: ['id'];
          },
        ];
      };
      public_attendance_answers: {
        Row: {
          answer_number: number | null;
          answer_text: string | null;
          attendance_field_id: string;
          created_at: string;
          id: string;
          public_registration_id: string;
          updated_at: string;
        };
        Insert: {
          answer_number?: number | null;
          answer_text?: string | null;
          attendance_field_id: string;
          created_at?: string;
          id?: string;
          public_registration_id: string;
          updated_at?: string;
        };
        Update: {
          answer_number?: number | null;
          answer_text?: string | null;
          attendance_field_id?: string;
          created_at?: string;
          id?: string;
          public_registration_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'public_attendance_answers_attendance_field_id_fkey';
            columns: ['attendance_field_id'];
            isOneToOne: false;
            referencedRelation: 'attendance_fields';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'public_attendance_answers_public_registration_id_fkey';
            columns: ['public_registration_id'];
            isOneToOne: false;
            referencedRelation: 'public_registrations';
            referencedColumns: ['id'];
          },
        ];
      };
      public_registration_answers: {
        Row: {
          answer_boolean: boolean | null;
          answer_date: string | null;
          answer_json: Json | null;
          answer_number: number | null;
          answer_text: string | null;
          created_at: string;
          event_field_id: string;
          id: string;
          public_registration_id: string;
          updated_at: string;
        };
        Insert: {
          answer_boolean?: boolean | null;
          answer_date?: string | null;
          answer_json?: Json | null;
          answer_number?: number | null;
          answer_text?: string | null;
          created_at?: string;
          event_field_id: string;
          id?: string;
          public_registration_id: string;
          updated_at?: string;
        };
        Update: {
          answer_boolean?: boolean | null;
          answer_date?: string | null;
          answer_json?: Json | null;
          answer_number?: number | null;
          answer_text?: string | null;
          created_at?: string;
          event_field_id?: string;
          id?: string;
          public_registration_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'public_registration_answers_event_field_id_fkey';
            columns: ['event_field_id'];
            isOneToOne: false;
            referencedRelation: 'event_fields';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'public_registration_answers_public_registration_id_fkey';
            columns: ['public_registration_id'];
            isOneToOne: false;
            referencedRelation: 'public_registrations';
            referencedColumns: ['id'];
          },
        ];
      };
      public_registrations: {
        Row: {
          created_at: string;
          email: string;
          event_id: string;
          first_name: string;
          id: string;
          idempotency_key: string | null;
          last_name: string;
          nickname: string | null;
          phone: string | null;
          registration_scope_key: string;
          status: Database['public']['Enums']['registration_status'];
          submitted_at: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          event_id: string;
          first_name: string;
          id?: string;
          idempotency_key?: string | null;
          last_name: string;
          nickname?: string | null;
          phone?: string | null;
          registration_scope_key?: string;
          status?: Database['public']['Enums']['registration_status'];
          submitted_at?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          event_id?: string;
          first_name?: string;
          id?: string;
          idempotency_key?: string | null;
          last_name?: string;
          nickname?: string | null;
          phone?: string | null;
          registration_scope_key?: string;
          status?: Database['public']['Enums']['registration_status'];
          submitted_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'public_registrations_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      registration_answers: {
        Row: {
          answer_boolean: boolean | null;
          answer_date: string | null;
          answer_json: Json | null;
          answer_number: number | null;
          answer_text: string | null;
          created_at: string;
          event_field_id: string;
          id: string;
          registration_id: string;
          updated_at: string;
        };
        Insert: {
          answer_boolean?: boolean | null;
          answer_date?: string | null;
          answer_json?: Json | null;
          answer_number?: number | null;
          answer_text?: string | null;
          created_at?: string;
          event_field_id: string;
          id?: string;
          registration_id: string;
          updated_at?: string;
        };
        Update: {
          answer_boolean?: boolean | null;
          answer_date?: string | null;
          answer_json?: Json | null;
          answer_number?: number | null;
          answer_text?: string | null;
          created_at?: string;
          event_field_id?: string;
          id?: string;
          registration_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'registration_answers_event_field_id_fkey';
            columns: ['event_field_id'];
            isOneToOne: false;
            referencedRelation: 'event_fields';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'registration_answers_registration_id_fkey';
            columns: ['registration_id'];
            isOneToOne: false;
            referencedRelation: 'registrations';
            referencedColumns: ['id'];
          },
        ];
      };
      registrations: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          idempotency_key: string | null;
          registration_scope_key: string;
          source: string;
          status: Database['public']['Enums']['registration_status'];
          submitted_at: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          idempotency_key?: string | null;
          registration_scope_key?: string;
          source?: string;
          status?: Database['public']['Enums']['registration_status'];
          submitted_at?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          idempotency_key?: string | null;
          registration_scope_key?: string;
          source?: string;
          status?: Database['public']['Enums']['registration_status'];
          submitted_at?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'registrations_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'registrations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      service_attendance: {
        Row: {
          checked_in_at: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_manual_entry: boolean;
          is_override: boolean;
          is_walk_in: boolean;
          metadata: NonNullable<Json>;
          rfid: string | null;
          service_date: string;
          service_seat_id: string | null;
          time_slot: string;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        Insert: {
          checked_in_at?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_manual_entry?: boolean;
          is_override?: boolean;
          is_walk_in?: boolean;
          metadata?: NonNullable<Json>;
          rfid?: string | null;
          service_date: string;
          service_seat_id?: string | null;
          time_slot: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          checked_in_at?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_manual_entry?: boolean;
          is_override?: boolean;
          is_walk_in?: boolean;
          metadata?: NonNullable<Json>;
          rfid?: string | null;
          service_date?: string;
          service_seat_id?: string | null;
          time_slot?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_attendance_service_seat_id_fkey';
            columns: ['service_seat_id'];
            isOneToOne: false;
            referencedRelation: 'service_seats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_attendance_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      service_excuse_requests: {
        Row: {
          approval_request_id: string | null;
          created_at: string;
          end_date: string | null;
          id: string;
          is_long_leave: boolean;
          member_id: string;
          reason: string | null;
          request_date: string;
          services: string[];
          start_date: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          approval_request_id?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          is_long_leave?: boolean;
          member_id: string;
          reason?: string | null;
          request_date: string;
          services?: string[];
          start_date?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          approval_request_id?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          is_long_leave?: boolean;
          member_id?: string;
          reason?: string | null;
          request_date?: string;
          services?: string[];
          start_date?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_excuse_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      service_exception_dates: {
        Row: {
          created_at: string;
          exception_date: string;
          id: string;
          reason: string;
        };
        Insert: {
          created_at?: string;
          exception_date: string;
          id?: string;
          reason: string;
        };
        Update: {
          created_at?: string;
          exception_date?: string;
          id?: string;
          reason?: string;
        };
        Relationships: [];
      };
      service_layouts: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          is_active: boolean;
          metadata: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description: string;
          id?: string;
          is_active?: boolean;
          metadata?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          is_active?: boolean;
          metadata?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      service_seats: {
        Row: {
          area: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          layout_id: string;
          metadata: NonNullable<Json>;
          seat_number: string | null;
          table_number: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          area?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          layout_id: string;
          metadata?: NonNullable<Json>;
          seat_number?: string | null;
          table_number: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          area?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          layout_id?: string;
          metadata?: NonNullable<Json>;
          seat_number?: string | null;
          table_number?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'service_seats_layout_id_fkey';
            columns: ['layout_id'];
            isOneToOne: false;
            referencedRelation: 'service_layouts';
            referencedColumns: ['id'];
          },
        ];
      };
      service_weekly_briefs: {
        Row: {
          created_at: string;
          generated_by: string | null;
          id: string;
          key_highlights: Json;
          metrics_snapshot: Json;
          peak_slot: string;
          summary: string;
          sunday_date: string;
          total_committed: number;
          total_present: number;
          total_walk_ins: number;
          unique_volunteers: number;
          turnup_rate: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          generated_by?: string | null;
          id?: string;
          key_highlights?: Json;
          metrics_snapshot?: Json;
          peak_slot: string;
          summary: string;
          sunday_date: string;
          total_committed?: number;
          total_present?: number;
          total_walk_ins?: number;
          unique_volunteers?: number;
          turnup_rate: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          generated_by?: string | null;
          id?: string;
          key_highlights?: Json;
          metrics_snapshot?: Json;
          peak_slot?: string;
          summary?: string;
          sunday_date?: string;
          total_committed?: number;
          total_present?: number;
          total_walk_ins?: number;
          unique_volunteers?: number;
          turnup_rate?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_commitment_history: {
        Row: {
          created_at: string;
          effective_date: string;
          id: string;
          metadata: NonNullable<Json>;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          effective_date: string;
          id?: string;
          metadata?: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          created_at?: string;
          effective_date?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_commitment_history_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      user_push_subscriptions: {
        Row: {
          auth_key: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh_key: string;
          user_id: string;
        };
        Insert: {
          auth_key: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh_key: string;
          user_id: string;
        };
        Update: {
          auth_key?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh_key?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_tokens: {
        Row: {
          created_at: string;
          id: string;
          token: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          token?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          token?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      users: {
        Row: {
          auth_user_id: string | null;
          avatar_object_key: string | null;
          category: string;
          created_at: string;
          date_of_birth: string | null;
          email: string | null;
          first_name: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          last_name: string | null;
          member_id: string;
          metadata: NonNullable<Json>;
          nickname: string | null;
          phone: string | null;
          role: string;
          updated_at: string;
          last_activity: string | null;
        };
        Insert: {
          auth_user_id?: string | null;
          avatar_object_key?: string | null;
          category?: string;
          created_at?: string;
          date_of_birth?: string | null;
          email?: string | null;
          first_name?: string | null;
          full_name: string;
          id?: string;
          is_active?: boolean;
          last_name?: string | null;
          member_id: string;
          metadata?: NonNullable<Json>;
          nickname?: string | null;
          phone?: string | null;
          role?: string;
          updated_at?: string;
        };
        Update: {
          auth_user_id?: string | null;
          avatar_object_key?: string | null;
          category?: string;
          created_at?: string;
          date_of_birth?: string | null;
          email?: string | null;
          first_name?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          last_name?: string | null;
          member_id?: string;
          metadata?: NonNullable<Json>;
          nickname?: string | null;
          phone?: string | null;
          role?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      service_excuse_sundays: {
        Row: {
          excuse_id: string;
          user_id: string;
          member_id: string;
          sunday_date: string;
          request_date_str: string;
          services: string[] | null;
          services_str: string | null;
          reason: string | null;
          status: string;
          is_long_leave: boolean | null;
        };
        Relationships: [];
      };
      approved_service_excuse_sundays: {
        Row: {
          excuse_id: string;
          user_id: string;
          member_id: string;
          sunday_date: string;
          request_date_str: string;
          services: string[] | null;
          services_str: string | null;
          reason: string | null;
          status: string;
          is_long_leave: boolean | null;
        };
        Relationships: [];
      };
      recruitment_application_latest_schedules_view: {
        Row: {
          application_id: string;
          evaluation_count: number;
          observation_count: number;
          scheduled_evaluation_on: string | null;
          scheduled_interview_on: string | null;
          scheduled_observation_on: string | null;
          scheduled_operations_onboarding_on: string | null;
          scheduled_orientation_on: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      add_member_note: {
        Args: {
          p_user_id: string;
          p_text: string;
          p_author_id: string;
          p_author_name: string;
        };
        Returns: undefined;
      };
      archive_app_access_webhook: {
        Args: { message_id: number };
        Returns: boolean;
      };
      consume_app_auth_code: {
        Args: { p_code_hash: string; p_app_slug: string; p_redirect_uri: string };
        Returns: string | null;
      };
      get_connected_app_webhook_secret: {
        Args: { p_app_slug: string };
        Returns: string | null;
      };
      link_member_auth_user: {
        Args: { p_auth_user_id: string };
        Returns: string | null;
      };
      move_app_access_webhook_to_dlq: {
        Args: { message_id: number; payload: Json; failure_reason: string };
        Returns: boolean;
      };
      pop_app_access_webhooks: {
        Args: { batch_size?: number };
        Returns: {
          msg_id: number;
          read_ct: number;
          enqueued_at: string;
          vt: string;
          message: Json;
        }[];
      };
      resolve_app_access: {
        Args: { p_auth_user_id: string; p_app_slug: string };
        Returns: Json;
      };
      check_and_increment_rate_limit: {
        Args: {
          p_key: string;
          p_window_ms: number;
          p_max_hits: number;
        };
        Returns: {
          allowed: boolean;
          remaining: number;
          retry_after_seconds: number;
        }[];
      };
      deploy_recruitment_applicant: {
        Args: { p_application_id: string };
        Returns: Json;
      };
      get_my_recruitment_application: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_public_app_settings: {
        Args: { p_keys?: string[] | null };
        Returns: Json;
      };
      get_admin_audit_log_facets: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      list_admin_audit_logs: {
        Args: {
          p_cursor_created_at?: string | null;
          p_cursor_id?: string | null;
          p_limit?: number;
          p_action?: string | null;
          p_resource_type?: string | null;
          p_resource_id?: string | null;
          p_actor_email?: string | null;
          p_source?: string | null;
          p_request_id?: string | null;
          p_date_from?: string | null;
          p_date_to?: string | null;
          p_search?: string | null;
        };
        Returns: {
          id: string;
          admin_id: string | null;
          actor_auth_user_id: string | null;
          actor_email: string | null;
          actor_role: string | null;
          actor_name: string | null;
          actor_avatar_object_key: string | null;
          action: string;
          resource_type: string;
          resource_id: string | null;
          request_id: string | null;
          source: string;
          metadata: NonNullable<Json>;
          created_at: string;
        }[];
      };
      get_public_recruitment_config: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_recruitment_application_by_token: {
        Args: { p_token: string };
        Returns: Json;
      };
      complete_recruitment_vmt_registration: {
        Args: {
          p_application_id: string;
          p_actor_user_id?: string | null;
          p_actor_email?: string | null;
        };
        Returns: Json;
      };
      apply_approval_decision: {
        Args: {
          p_approval_id: string;
          p_decision: string;
          p_decision_notes?: string | null;
          p_decided_by_user_id?: string | null;
          p_decided_by_email?: string | null;
        };
        Returns: Json;
      };
      delegate_approval_request: {
        Args: {
          p_approval_id: string;
          p_assigned_to_email: string;
          p_assigned_to_user_id?: string | null;
        };
        Returns: Json;
      };
      list_slod_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          auth_user_id: string;
          email: string;
          name: string;
          avatar_object_key: string | null;
        }[];
      };
      archive_push_reminder: {
        Args: { message_id: number };
        Returns: boolean;
      };
      generate_upcoming_sunday_push_reminders: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      pop_push_reminders: {
        Args: { batch_size?: number };
        Returns: {
          message: { message?: string; target_url?: string; url?: string; user_id?: string };
          msg_id: number;
        }[];
      };
      apply_bulk_attendance_answer_upsert: {
        Args: { p_answers: Json; p_event_id: string; p_field_ids: string[]; p_rows: Json };
        Returns: undefined;
      };
      apply_bulk_member_upsert: {
        Args: { p_rows: Json };
        Returns: {
          inserted_count: number;
          updated_count: number;
        }[];
      };
      apply_bulk_recruitment_import: {
        Args: { p_rows: Json };
        Returns: {
          inserted_count: number;
          skipped_count: number;
        }[];
      };
      apply_bulk_public_registration_upsert: {
        Args: { p_answers: Json; p_event_id: string; p_field_ids: string[]; p_rows: Json };
        Returns: {
          inserted_count: number;
          updated_count: number;
        }[];
      };
      apply_bulk_registration_upsert: {
        Args: { p_answers: Json; p_event_id: string; p_field_ids: string[]; p_rows: Json };
        Returns: {
          inserted_count: number;
          updated_count: number;
        }[];
      };
      apply_bulk_service_attendance_upsert: {
        Args: { p_admin_user_id?: string; p_layout_id: string; p_rows: Json };
        Returns: {
          inserted_count: number;
          total_count: number;
          updated_count: number;
        }[];
      };
      archive_email_notification: { Args: { message_id: number }; Returns: boolean };
      broadcast_app_notification: {
        Args: {
          p_created_by?: string;
          p_message: string;
          p_target_role?: string;
          p_target_roles?: string[];
          p_target_type: string;
          p_title: string;
          p_user_ids?: string[];
        };
        Returns: string;
      };
      calculate_attendance_score: {
        Args: {
          p_absences: number;
          p_attended: number;
          p_excused: number;
          p_wi_5th_sunday?: number;
          p_wi_9am_3pm: number;
        };
        Returns: number;
      };
      duplicate_event: {
        Args: {
          p_admin_auth_user_id?: string;
          p_new_slug: string;
          p_new_title: string;
          p_source_event_id: string;
        };
        Returns: string;
      };
      duplicate_form: {
        Args: {
          p_admin_auth_user_id?: string;
          p_new_slug: string;
          p_new_title: string;
          p_source_form_id: string;
        };
        Returns: string;
      };
      enqueue_email_notification: { Args: { payload: Json }; Returns: number };
      generate_user_token: { Args: Record<PropertyKey, never>; Returns: string };
      get_admin_roles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          auth_user_id: string;
          avatar_object_key: string;
          created_at: string;
          email: string;
          has_member_profile: boolean;
          id: string;
          name: string;
          role: string;
        }[];
      };
      get_broadcast_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      get_commitment_dashboard_stats: {
        Args: {
          p_category?: string;
          p_end_date: string;
          p_excuse_event_id?: string;
          p_page?: number;
          p_page_size?: number;
          p_role?: string;
          p_search_query?: string;
          p_start_date: string;
        };
        Returns: {
          absences: number;
          attendance_score: number;
          attended: number;
          avatar_object_key: string;
          category: string;
          committed: number;
          email: string;
          excused: number;
          full_name: string;
          member_id: string;
          nickname: string;
          role: string;
          start_date: string;
          total_count: number;
          user_id: string;
          wi_12nn: number;
          wi_5th_sunday: number;
          wi_9am_3pm: number;
        }[];
      };
      get_current_admin_id: { Args: Record<PropertyKey, never>; Returns: string };
      get_event_registration_count: { Args: { p_event_id: string }; Returns: number };
      get_member_event_history: { Args: { p_user_id: string }; Returns: Json };
      get_member_service_attendance_stats: {
        Args: {
          p_end_date: string;
          p_page?: number;
          p_page_size?: number;
          p_search_query?: string;
          p_start_date: string;
        };
        Returns: {
          email: string;
          full_name: string;
          member_id: string;
          total_checkins: number;
          total_count: number;
          total_manual_entries: number;
          total_missed_commitments: number;
          total_overrides: number;
          total_walkins: number;
          user_id: string;
        }[];
      };
      get_my_admin_auth_context: {
        Args: Record<PropertyKey, never>;
        Returns: {
          permissions: string[];
          role: string;
        }[];
      };
      list_rbac_roles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          assigned_user_count: number;
          created_at: string;
          description: string;
          is_assignable: boolean;
          is_system: boolean;
          key: string;
          label: string;
          permissions: string[];
          updated_at: string;
        }[];
      };
      get_nearest_upcoming_sunday: { Args: { base_date: string }; Returns: string };
      get_public_event_registration_count: { Args: { p_event_id: string }; Returns: number };
      get_service_dashboard_stats: {
        Args: {
          p_end_date?: string;
          p_month?: number;
          p_start_date?: string;
          p_sunday_date?: string;
          p_year?: number;
        };
        Returns: Json;
      };
      get_total_event_registration_count: { Args: { p_event_id: string }; Returns: number };
      get_volunteer_attendance_log: {
        Args: {
          p_end_date: string;
          p_excuse_event_id?: string;
          p_start_date: string;
          p_user_id: string;
        };
        Returns: {
          checked_in_at: string;
          id: string;
          is_manual_entry: boolean;
          is_override: boolean;
          is_walk_in: boolean;
          service_date: string;
          status: string;
          time_slot: string;
        }[];
      };
      has_admin_permission: { Args: { p_permission: string }; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin_member_viewer: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin_or_slod: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin_viewer: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_check_in_operator: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_kiosk: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_valid_email: { Args: { email_input: string; strict?: boolean }; Returns: boolean };
      jsonb_diff: {
        Args: { ignored_keys?: string[]; val_new: Json; val_old: Json };
        Returns: Json;
      };
      last_activity: { Args: { u: Database['public']['Tables']['users']['Row'] }; Returns: string };
      list_auth_users: {
        Args: { p_search?: string };
        Returns: {
          avatar_object_key: string;
          created_at: string;
          email: string;
          has_member_profile: boolean;
          id: string;
          last_sign_in_at: string;
          name: string;
        }[];
      };
      list_event_attendees_v2: {
        Args: { p_event_id: string };
        Returns: {
          attendance_enabled: boolean;
          results: Json;
        }[];
      };
      list_unregistered_members: {
        Args: {
          p_event_id: string;
          p_offset: number;
          p_page_size: number;
          p_search_term: string | null;
        };
        Returns: {
          items: Json;
          total_count: number;
        }[];
      };
      list_verified_auth_users: {
        Args: { p_search?: string };
        Returns: {
          avatar_object_key: string;
          created_at: string;
          email: string;
          full_name: string;
          has_member_profile: boolean;
          id: string;
          last_name: string;
          last_sign_in_at: string;
          name: string;
        }[];
      };
      member_registration_count: {
        Args: { e: Database['public']['Tables']['events']['Row'] };
        Returns: number;
      };
      pop_email_notifications: {
        Args: { batch_size?: number };
        Returns: {
          enqueued_at: string;
          message: Json;
          msg_id: number;
          read_ct: number;
          vt: string;
        }[];
      };
      public_registration_count: {
        Args: { e: Database['public']['Tables']['events']['Row'] };
        Returns: number;
      };
      reorder_attendance_fields: {
        Args: { p_event_id: string; p_ordered_ids: string[] };
        Returns: undefined;
      };
      reorder_event_fields: {
        Args: { p_event_id: string; p_ordered_ids: string[] };
        Returns: undefined;
      };
      reorder_form_fields: {
        Args: { p_field_ids: string[]; p_form_id: string };
        Returns: undefined;
      };
      tokenize_all_users: { Args: Record<PropertyKey, never>; Returns: number };
      trigger_email_processor: { Args: Record<PropertyKey, never>; Returns: undefined };
    };
    Enums: {
      approval_entity_type: 'form_submission' | 'service_excuse' | 'recruitment_endorsement';
      approval_status: 'pending' | 'approved' | 'rejected' | 'cancelled';
      attendance_field_type:
        | 'text'
        | 'textarea'
        | 'number'
        | 'email'
        | 'phone'
        | 'select'
        | 'radio'
        | 'checkbox'
        | 'multi_select'
        | 'multi_select_toggle'
        | 'date'
        | 'datetime'
        | 'boolean'
        | 'color_picker'
        | 'rating';
      attendee_kind: 'registered' | 'public';
      duplicate_policy: 'block' | 'allow_update' | 'allow_multiple' | 'allow_multiple_update';
      event_field_type:
        | 'text'
        | 'textarea'
        | 'number'
        | 'email'
        | 'phone'
        | 'select'
        | 'radio'
        | 'checkbox'
        | 'multi_select'
        | 'date'
        | 'datetime'
        | 'boolean'
        | 'multi_select_toggle'
        | 'color_picker'
        | 'rating';
      event_status: 'draft' | 'published' | 'archived';
      registration_mode: 'open' | 'closed';
      registration_status: 'submitted' | 'updated' | 'cancelled';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      attendance_field_type: [
        'text',
        'textarea',
        'number',
        'email',
        'phone',
        'select',
        'radio',
        'checkbox',
        'multi_select',
        'multi_select_toggle',
        'date',
        'datetime',
        'boolean',
        'color_picker',
        'rating',
      ],
      attendee_kind: ['registered', 'public'],
      duplicate_policy: ['block', 'allow_update', 'allow_multiple', 'allow_multiple_update'],
      event_field_type: [
        'text',
        'textarea',
        'number',
        'email',
        'phone',
        'select',
        'radio',
        'checkbox',
        'multi_select',
        'date',
        'datetime',
        'boolean',
        'multi_select_toggle',
        'color_picker',
        'rating',
      ],
      event_status: ['draft', 'published', 'archived'],
      registration_mode: ['open', 'closed'],
      registration_status: ['submitted', 'updated', 'cancelled'],
    },
  },
} as const;
