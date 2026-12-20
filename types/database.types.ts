export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      answer_options: {
        Row: {
          competency_effect_json: NonNullable<Json>
          created_at: string
          explanation: string | null
          id: string
          is_correct: boolean | null
          match_target_id: string
          match_text: string | null
          order_index: number
          points: number
          question_id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          competency_effect_json?: NonNullable<Json>
          created_at?: string
          explanation?: string | null
          id?: string
          is_correct?: boolean | null
          match_target_id?: string
          match_text?: string | null
          order_index?: number
          points?: number
          question_id: string
          text: string
        }
        Update: {
          competency_effect_json?: NonNullable<Json>
          created_at?: string
          explanation?: string | null
          id?: string
          is_correct?: boolean | null
          match_target_id?: string
          match_text?: string | null
          order_index?: number
          points?: number
          question_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "answer_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      application_comparison_scores: {
        Row: {
          application_id: string
          behavior_fit: number | null
          candidate_id: string
          completed_required_tests: boolean
          composite_score: number | null
          created_at: string
          fit_score: number | null
          id: string
          job_id: string
          motivation_fit: number | null
          overall_score: number | null
          percentile: number | null
          rank_position: number | null
          recommendation: string | null
          risk_level: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          behavior_fit?: number | null
          candidate_id: string
          completed_required_tests?: boolean
          composite_score?: number | null
          created_at?: string
          fit_score?: number | null
          id?: string
          job_id: string
          motivation_fit?: number | null
          overall_score?: number | null
          percentile?: number | null
          rank_position?: number | null
          recommendation?: string | null
          risk_level?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string
          behavior_fit?: number | null
          candidate_id?: string
          completed_required_tests?: boolean
          composite_score?: number | null
          created_at?: string
          fit_score?: number | null
          id?: string
          job_id?: string
          motivation_fit?: number | null
          overall_score?: number | null
          percentile?: number | null
          rank_position?: number | null
          recommendation?: string | null
          risk_level?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_comparison_scores_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_comparison_scores_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_comparison_scores_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_comparison_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_comparison_scores_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      application_competency_summary: {
        Row: {
          application_id: string
          competency_key: string
          created_at: string
          id: string
          interpretation_direction: string | null
          is_below_minimum: boolean
          level: string | null
          max_score: number | null
          percentage: number | null
          score: number | null
          weighted_score: number | null
        }
        ComputedFields: never
        Insert: {
          application_id: string
          competency_key: string
          created_at?: string
          id?: string
          interpretation_direction?: string | null
          is_below_minimum?: boolean
          level?: string | null
          max_score?: number | null
          percentage?: number | null
          score?: number | null
          weighted_score?: number | null
        }
        Update: {
          application_id?: string
          competency_key?: string
          created_at?: string
          id?: string
          interpretation_direction?: string | null
          is_below_minimum?: boolean
          level?: string | null
          max_score?: number | null
          percentage?: number | null
          score?: number | null
          weighted_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "application_competency_summary_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_package_tests: {
        Row: {
          contributes_to_overall: boolean
          created_at: string
          id: string
          is_required: boolean
          order_index: number
          package_id: string
          passing_score: number | null
          test_version_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          contributes_to_overall?: boolean
          created_at?: string
          id?: string
          is_required?: boolean
          order_index?: number
          package_id: string
          passing_score?: number | null
          test_version_id: string
          weight?: number
        }
        Update: {
          contributes_to_overall?: boolean
          created_at?: string
          id?: string
          is_required?: boolean
          order_index?: number
          package_id?: string
          passing_score?: number | null
          test_version_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "assessment_package_tests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "assessment_package_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_package_tests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "assessment_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_package_tests_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "assessment_package_tests_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "assessment_package_tests_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_packages: {
        Row: {
          company_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_system: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_packages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_packages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_session_events: {
        Row: {
          application_id: string
          client_event_id: string
          client_occurred_at: string | null
          company_id: string
          event_type: string
          id: number
          metadata: NonNullable<Json>
          occurred_at: string
          question_id: string | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          client_event_id: string
          client_occurred_at?: string | null
          company_id: string
          event_type: string
          id?: never
          metadata?: NonNullable<Json>
          occurred_at?: string
          question_id?: string | null
          session_id: string
        }
        Update: {
          application_id?: string
          client_event_id?: string
          client_occurred_at?: string | null
          company_id?: string
          event_type?: string
          id?: never
          metadata?: NonNullable<Json>
          occurred_at?: string
          question_id?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_session_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_session_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_session_events_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_session_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      builder_save_state: {
        Row: {
          client_payload_hash: string | null
          last_actor_id: string | null
          last_expected_revision: number | null
          last_payload_hash: string | null
          last_request_id: string | null
          last_revision: number | null
          publication_request_id: string | null
          published_from_revision: number | null
          saved_at: string | null
          version_id: string
          write_transaction: number | null
        }
        ComputedFields: never
        Insert: {
          client_payload_hash?: string | null
          last_actor_id?: string | null
          last_expected_revision?: number | null
          last_payload_hash?: string | null
          last_request_id?: string | null
          last_revision?: number | null
          publication_request_id?: string | null
          published_from_revision?: number | null
          saved_at?: string | null
          version_id: string
          write_transaction?: number | null
        }
        Update: {
          client_payload_hash?: string | null
          last_actor_id?: string | null
          last_expected_revision?: number | null
          last_payload_hash?: string | null
          last_request_id?: string | null
          last_revision?: number | null
          publication_request_id?: string | null
          published_from_revision?: number | null
          saved_at?: string | null
          version_id?: string
          write_transaction?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "builder_save_state_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "builder_save_state_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "builder_save_state_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_answers: {
        Row: {
          answer_json: NonNullable<Json>
          answer_text: string | null
          created_at: string
          id: string
          is_correct: boolean | null
          points_awarded: number | null
          question_id: string
          raw_score: number | null
          selected_option_id: string | null
          session_id: string
          time_spent_seconds: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_json?: NonNullable<Json>
          answer_text?: string | null
          created_at?: string
          id?: string
          is_correct?: boolean | null
          points_awarded?: number | null
          question_id: string
          raw_score?: number | null
          selected_option_id?: string | null
          session_id: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Update: {
          answer_json?: NonNullable<Json>
          answer_text?: string | null
          created_at?: string
          id?: string
          is_correct?: boolean | null
          points_awarded?: number | null
          question_id?: string
          raw_score?: number | null
          selected_option_id?: string | null
          session_id?: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_answers_selected_option_id_fkey"
            columns: ["selected_option_id"]
            isOneToOne: false
            referencedRelation: "answer_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_applications: {
        Row: {
          behavior_fit: number | null
          candidate_id: string
          company_id: string
          completed_at: string | null
          composite_result_json: Json | null
          composite_score: number | null
          created_at: string
          current_stage: string | null
          fit_score: number | null
          id: string
          job_id: string
          motivation_fit: number | null
          overall_score: number | null
          recommendation: string | null
          requires_review: boolean
          risk_level: string | null
          scoring_revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          behavior_fit?: number | null
          candidate_id: string
          company_id: string
          completed_at?: string | null
          composite_result_json?: Json | null
          composite_score?: number | null
          created_at?: string
          current_stage?: string | null
          fit_score?: number | null
          id?: string
          job_id: string
          motivation_fit?: number | null
          overall_score?: number | null
          recommendation?: string | null
          requires_review?: boolean
          risk_level?: string | null
          scoring_revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          behavior_fit?: number | null
          candidate_id?: string
          company_id?: string
          completed_at?: string | null
          composite_result_json?: Json | null
          composite_score?: number | null
          created_at?: string
          current_stage?: string | null
          fit_score?: number | null
          id?: string
          job_id?: string
          motivation_fit?: number | null
          overall_score?: number | null
          recommendation?: string | null
          requires_review?: boolean
          risk_level?: string | null
          scoring_revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_applications_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_applications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_comparison_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_reports: {
        Row: {
          application_id: string
          behavior_fit: number | null
          candidate_id: string
          composite_result_json: Json | null
          composite_score: number | null
          created_at: string
          fit_score: number | null
          id: string
          interview_questions_json: NonNullable<Json>
          motivation_fit: number | null
          overall_score: number | null
          recommendation: string | null
          report_text: string | null
          risks_json: NonNullable<Json>
          strengths_json: NonNullable<Json>
          suggested_roles_json: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          application_id: string
          behavior_fit?: number | null
          candidate_id: string
          composite_result_json?: Json | null
          composite_score?: number | null
          created_at?: string
          fit_score?: number | null
          id?: string
          interview_questions_json?: NonNullable<Json>
          motivation_fit?: number | null
          overall_score?: number | null
          recommendation?: string | null
          report_text?: string | null
          risks_json?: NonNullable<Json>
          strengths_json?: NonNullable<Json>
          suggested_roles_json?: NonNullable<Json>
        }
        Update: {
          application_id?: string
          behavior_fit?: number | null
          candidate_id?: string
          composite_result_json?: Json | null
          composite_score?: number | null
          created_at?: string
          fit_score?: number | null
          id?: string
          interview_questions_json?: NonNullable<Json>
          motivation_fit?: number | null
          overall_score?: number | null
          recommendation?: string | null
          report_text?: string | null
          risks_json?: NonNullable<Json>
          strengths_json?: NonNullable<Json>
          suggested_roles_json?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "candidate_reports_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_reports_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_risk_flags: {
        Row: {
          application_id: string
          created_at: string
          description: string | null
          id: string
          risk_key: string
          risk_level: string
          source: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          description?: string | null
          id?: string
          risk_key: string
          risk_level: string
          source?: string | null
          title: string
        }
        Update: {
          application_id?: string
          created_at?: string
          description?: string | null
          id?: string
          risk_key?: string
          risk_level?: string
          source?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_risk_flags_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      candidates: {
        Row: {
          city: string | null
          company_id: string
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          metadata: NonNullable<Json>
          phone: string | null
          profile_completed_at: string | null
          resume_url: string | null
          source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          company_id: string
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          metadata?: NonNullable<Json>
          phone?: string | null
          profile_completed_at?: string | null
          resume_url?: string | null
          source?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          metadata?: NonNullable<Json>
          phone?: string | null
          profile_completed_at?: string | null
          resume_url?: string | null
          source?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          bin_or_iin: string | null
          city_id: string | null
          created_at: string
          id: string
          industry: string | null
          logo_url: string | null
          name: string
          settings: NonNullable<Json>
          status: string
          suspended_at: string | null
          suspended_by: string | null
          suspension_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bin_or_iin?: string | null
          city_id?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          logo_url?: string | null
          name: string
          settings?: NonNullable<Json>
          status?: string
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          updated_at?: string
        }
        Update: {
          bin_or_iin?: string | null
          city_id?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          logo_url?: string | null
          name?: string
          settings?: NonNullable<Json>
          status?: string
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "system_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "companies_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_audit_logs: {
        Row: {
          action: string
          actor_user_id: string
          company_id: string
          created_at: string
          id: string
          metadata_json: NonNullable<Json>
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          company_id: string
          created_at?: string
          id?: string
          metadata_json?: NonNullable<Json>
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string
          company_id?: string
          created_at?: string
          id?: string
          metadata_json?: NonNullable<Json>
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_audit_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_system_test_access: {
        Row: {
          company_id: string
          granted_at: string
          granted_by: string | null
          test_template_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          granted_at?: string
          granted_by?: string | null
          test_template_id: string
        }
        Update: {
          company_id?: string
          granted_at?: string
          granted_by?: string | null
          test_template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_system_test_access_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_system_test_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_system_test_access_test_template_id_fkey"
            columns: ["test_template_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_system_test_access_test_template_id_fkey"
            columns: ["test_template_id"]
            isOneToOne: false
            referencedRelation: "test_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      company_test_permissions: {
        Row: {
          can_create_custom_tests: boolean
          company_id: string
          created_at: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          can_create_custom_tests?: boolean
          company_id: string
          created_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          can_create_custom_tests?: boolean
          company_id?: string
          created_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_test_permissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_test_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_users: {
        Row: {
          company_id: string
          created_at: string
          id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          role: string
          status?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_users_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      competency_scores: {
        Row: {
          application_id: string
          competency_key: string
          created_at: string
          id: string
          interpretation: string | null
          level: string | null
          max_score: number | null
          percentage: number | null
          result_id: string | null
          score: number | null
        }
        ComputedFields: never
        Insert: {
          application_id: string
          competency_key: string
          created_at?: string
          id?: string
          interpretation?: string | null
          level?: string | null
          max_score?: number | null
          percentage?: number | null
          result_id?: string | null
          score?: number | null
        }
        Update: {
          application_id?: string
          competency_key?: string
          created_at?: string
          id?: string
          interpretation?: string | null
          level?: string | null
          max_score?: number | null
          percentage?: number | null
          result_id?: string | null
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "competency_scores_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competency_scores_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: false
            referencedRelation: "test_results"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_answers: {
        Row: {
          answer_json: NonNullable<Json>
          answer_text: string | null
          created_at: string
          id: string
          is_correct: boolean | null
          points_awarded: number | null
          question_id: string
          raw_score: number | null
          selected_option_id: string | null
          session_id: string
          time_spent_seconds: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_json?: NonNullable<Json>
          answer_text?: string | null
          created_at?: string
          id?: string
          is_correct?: boolean | null
          points_awarded?: number | null
          question_id: string
          raw_score?: number | null
          selected_option_id?: string | null
          session_id: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Update: {
          answer_json?: NonNullable<Json>
          answer_text?: string | null
          created_at?: string
          id?: string
          is_correct?: boolean | null
          points_awarded?: number | null
          question_id?: string
          raw_score?: number | null
          selected_option_id?: string | null
          session_id?: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_answers_selected_option_id_fkey"
            columns: ["selected_option_id"]
            isOneToOne: false
            referencedRelation: "answer_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_competency_scores: {
        Row: {
          competency_key: string
          created_at: string
          id: string
          interpretation: string | null
          level: string | null
          max_score: number | null
          participant_id: string
          percentage: number | null
          result_id: string | null
          score: number | null
        }
        ComputedFields: never
        Insert: {
          competency_key: string
          created_at?: string
          id?: string
          interpretation?: string | null
          level?: string | null
          max_score?: number | null
          participant_id: string
          percentage?: number | null
          result_id?: string | null
          score?: number | null
        }
        Update: {
          competency_key?: string
          created_at?: string
          id?: string
          interpretation?: string | null
          level?: string | null
          max_score?: number | null
          participant_id?: string
          percentage?: number | null
          result_id?: string | null
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_competency_scores_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_competency_scores_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_test_results"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_competency_summary: {
        Row: {
          competency_key: string
          created_at: string
          id: string
          interpretation_direction: string | null
          is_below_minimum: boolean
          level: string | null
          max_score: number | null
          participant_id: string
          percentage: number | null
          score: number | null
          weighted_score: number | null
        }
        ComputedFields: never
        Insert: {
          competency_key: string
          created_at?: string
          id?: string
          interpretation_direction?: string | null
          is_below_minimum?: boolean
          level?: string | null
          max_score?: number | null
          participant_id: string
          percentage?: number | null
          score?: number | null
          weighted_score?: number | null
        }
        Update: {
          competency_key?: string
          created_at?: string
          id?: string
          interpretation_direction?: string | null
          is_below_minimum?: boolean
          level?: string | null
          max_score?: number | null
          participant_id?: string
          percentage?: number | null
          score?: number | null
          weighted_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_competency_summary_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_competency_weights: {
        Row: {
          company_id: string
          competency_key: string
          created_at: string
          employee_assessment_id: string
          id: string
          is_required: boolean
          minimum_score: number | null
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competency_key: string
          created_at?: string
          employee_assessment_id: string
          id?: string
          is_required?: boolean
          minimum_score?: number | null
          updated_at?: string
          weight?: number
        }
        Update: {
          company_id?: string
          competency_key?: string
          created_at?: string
          employee_assessment_id?: string
          id?: string
          is_required?: boolean
          minimum_score?: number | null
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_competency_weig_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_competency_weig_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_competency_weig_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_comparison_filters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_competency_weights_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_dimension_scores: {
        Row: {
          assessment_domain: string
          company_id: string
          created_at: string
          dimension_id: string
          dimension_key: string
          display_order: number | null
          employee_assessment_id: string
          group_key: string
          id: string
          interpretation_direction: string
          participant_id: string
          percentage: number | null
          scoring_revision: number
          session_id: string | null
          source_type: string
          test_version_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          assessment_domain: string
          company_id: string
          created_at?: string
          dimension_id: string
          dimension_key: string
          display_order?: number | null
          employee_assessment_id: string
          group_key: string
          id?: string
          interpretation_direction: string
          participant_id: string
          percentage?: number | null
          scoring_revision: number
          session_id?: string | null
          source_type: string
          test_version_id?: string | null
          title: string
        }
        Update: {
          assessment_domain?: string
          company_id?: string
          created_at?: string
          dimension_id?: string
          dimension_key?: string
          display_order?: number | null
          employee_assessment_id?: string
          group_key?: string
          id?: string
          interpretation_direction?: string
          participant_id?: string
          percentage?: number | null
          scoring_revision?: number
          session_id?: string | null
          source_type?: string
          test_version_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_dimension_score_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_score_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_score_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_comparison_filters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_scores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_scores_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_scores_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_scores_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_scores_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "employee_assessment_dimension_scores_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_invitations: {
        Row: {
          company_id: string
          consent_given_at: string | null
          consent_version: string | null
          created_at: string
          employee_assessment_id: string
          employee_id: string
          expires_at: string | null
          id: string
          opened_at: string | null
          participant_id: string
          sent_at: string | null
          status: string
          token: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          consent_given_at?: string | null
          consent_version?: string | null
          created_at?: string
          employee_assessment_id: string
          employee_id: string
          expires_at?: string | null
          id?: string
          opened_at?: string | null
          participant_id: string
          sent_at?: string | null
          status?: string
          token: string
        }
        Update: {
          company_id?: string
          consent_given_at?: string | null
          consent_version?: string | null
          created_at?: string
          employee_assessment_id?: string
          employee_id?: string
          expires_at?: string | null
          id?: string
          opened_at?: string | null
          participant_id?: string
          sent_at?: string | null
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_invitations_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_invitations_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_invitations_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_comparison_filters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_invitations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_invitations_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_participants: {
        Row: {
          company_id: string
          completed_at: string | null
          created_at: string
          current_stage: string | null
          employee_assessment_id: string
          employee_id: string
          fit_score: number | null
          id: string
          overall_score: number | null
          recommendation: string | null
          requires_review: boolean
          risk_level: string | null
          scoring_revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          completed_at?: string | null
          created_at?: string
          current_stage?: string | null
          employee_assessment_id: string
          employee_id: string
          fit_score?: number | null
          id?: string
          overall_score?: number | null
          recommendation?: string | null
          requires_review?: boolean
          risk_level?: string | null
          scoring_revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          completed_at?: string | null
          created_at?: string
          current_stage?: string | null
          employee_assessment_id?: string
          employee_id?: string
          fit_score?: number | null
          id?: string
          overall_score?: number | null
          recommendation?: string | null
          requires_review?: boolean
          risk_level?: string | null
          scoring_revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_participants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_participants_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_participants_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_participants_employee_assessment_id_fkey"
            columns: ["employee_assessment_id"]
            isOneToOne: false
            referencedRelation: "employee_comparison_filters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_participants_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_reports: {
        Row: {
          created_at: string
          employee_id: string
          fit_score: number | null
          id: string
          interview_questions_json: NonNullable<Json>
          overall_score: number | null
          participant_id: string
          recommendation: string | null
          report_text: string | null
          risks_json: NonNullable<Json>
          strengths_json: NonNullable<Json>
          suggested_roles_json: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          fit_score?: number | null
          id?: string
          interview_questions_json?: NonNullable<Json>
          overall_score?: number | null
          participant_id: string
          recommendation?: string | null
          report_text?: string | null
          risks_json?: NonNullable<Json>
          strengths_json?: NonNullable<Json>
          suggested_roles_json?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          employee_id?: string
          fit_score?: number | null
          id?: string
          interview_questions_json?: NonNullable<Json>
          overall_score?: number | null
          participant_id?: string
          recommendation?: string | null
          report_text?: string | null
          risks_json?: NonNullable<Json>
          strengths_json?: NonNullable<Json>
          suggested_roles_json?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_reports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_reports_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: true
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_risk_flags: {
        Row: {
          created_at: string
          description: string | null
          id: string
          participant_id: string
          risk_key: string
          risk_level: string
          source: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          participant_id: string
          risk_key: string
          risk_level: string
          source?: string | null
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          participant_id?: string
          risk_key?: string
          risk_level?: string
          source?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_risk_flags_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_session_events: {
        Row: {
          client_event_id: string
          client_occurred_at: string | null
          company_id: string
          event_type: string
          id: number
          metadata: NonNullable<Json>
          occurred_at: string
          participant_id: string
          question_id: string | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          client_event_id: string
          client_occurred_at?: string | null
          company_id: string
          event_type: string
          id?: never
          metadata?: NonNullable<Json>
          occurred_at?: string
          participant_id: string
          question_id?: string | null
          session_id: string
        }
        Update: {
          client_event_id?: string
          client_occurred_at?: string | null
          company_id?: string
          event_type?: string
          id?: never
          metadata?: NonNullable<Json>
          occurred_at?: string
          participant_id?: string
          question_id?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_session_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_session_events_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_session_events_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_session_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_sessions: {
        Row: {
          active_client_id_hash: string | null
          active_device_id_hash: string | null
          completed_at: string | null
          created_at: string
          deadline_at: string | null
          employee_id: string
          id: string
          last_heartbeat_at: string | null
          lease_expires_at: string | null
          max_score: number | null
          package_contributes_to_overall: boolean
          package_id: string | null
          package_is_required: boolean | null
          package_order_index: number | null
          package_passing_score: number | null
          package_weight: number | null
          participant_id: string
          percentage: number | null
          score: number | null
          started_at: string | null
          status: string
          submission_reason: string | null
          test_version_id: string
          time_spent_seconds: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_client_id_hash?: string | null
          active_device_id_hash?: string | null
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          employee_id: string
          id?: string
          last_heartbeat_at?: string | null
          lease_expires_at?: string | null
          max_score?: number | null
          package_contributes_to_overall?: boolean
          package_id?: string | null
          package_is_required?: boolean | null
          package_order_index?: number | null
          package_passing_score?: number | null
          package_weight?: number | null
          participant_id: string
          percentage?: number | null
          score?: number | null
          started_at?: string | null
          status?: string
          submission_reason?: string | null
          test_version_id: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Update: {
          active_client_id_hash?: string | null
          active_device_id_hash?: string | null
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          employee_id?: string
          id?: string
          last_heartbeat_at?: string | null
          lease_expires_at?: string | null
          max_score?: number | null
          package_contributes_to_overall?: boolean
          package_id?: string | null
          package_is_required?: boolean | null
          package_order_index?: number | null
          package_passing_score?: number | null
          package_weight?: number | null
          participant_id?: string
          percentage?: number | null
          score?: number | null
          started_at?: string | null
          status?: string
          submission_reason?: string | null
          test_version_id?: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_sessions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_sessions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "assessment_package_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_sessions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "assessment_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_sessions_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_sessions_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "employee_assessment_sessions_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "employee_assessment_sessions_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_test_results: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          level: string | null
          max_score: number | null
          participant_id: string
          percentage: number | null
          raw_score: number | null
          recalculated_at: string | null
          requires_review: boolean
          scored_at: string | null
          scoring_engine_version: string | null
          scoring_result_json: Json | null
          scoring_revision: number
          scoring_schema_version: string | null
          session_id: string
          summary: string | null
          test_version_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          level?: string | null
          max_score?: number | null
          participant_id: string
          percentage?: number | null
          raw_score?: number | null
          recalculated_at?: string | null
          requires_review?: boolean
          scored_at?: string | null
          scoring_engine_version?: string | null
          scoring_result_json?: Json | null
          scoring_revision?: number
          scoring_schema_version?: string | null
          session_id: string
          summary?: string | null
          test_version_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          level?: string | null
          max_score?: number | null
          participant_id?: string
          percentage?: number | null
          raw_score?: number | null
          recalculated_at?: string | null
          requires_review?: boolean
          scored_at?: string | null
          scoring_engine_version?: string | null
          scoring_result_json?: Json | null
          scoring_revision?: number
          scoring_schema_version?: string | null
          session_id?: string
          summary?: string | null
          test_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessment_test_results_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_test_results_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "employee_assessment_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_test_results_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "employee_assessment_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessment_test_results_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "employee_assessment_test_results_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "employee_assessment_test_results_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessments: {
        Row: {
          assessment_package_id: string
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          interpretation_policy_json: Json | null
          passing_score: number | null
          recommendation_policy_json: Json | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_package_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          interpretation_policy_json?: Json | null
          passing_score?: number | null
          recommendation_policy_json?: Json | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assessment_package_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          interpretation_policy_json?: Json | null
          passing_score?: number | null
          recommendation_policy_json?: Json | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assessments_assessment_package_id_fkey"
            columns: ["assessment_package_id"]
            isOneToOne: false
            referencedRelation: "assessment_package_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessments_assessment_package_id_fkey"
            columns: ["assessment_package_id"]
            isOneToOne: false
            referencedRelation: "assessment_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assessments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          company_id: string
          created_at: string
          department: string | null
          email: string
          full_name: string
          id: string
          metadata: NonNullable<Json>
          phone: string | null
          profile_completed_at: string | null
          role_title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          department?: string | null
          email: string
          full_name: string
          id?: string
          metadata?: NonNullable<Json>
          phone?: string | null
          profile_completed_at?: string | null
          role_title?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          department?: string | null
          email?: string
          full_name?: string
          id?: string
          metadata?: NonNullable<Json>
          phone?: string | null
          profile_completed_at?: string | null
          role_title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          application_id: string
          candidate_id: string
          company_id: string
          consent_given_at: string | null
          consent_version: string | null
          created_at: string
          expires_at: string | null
          id: string
          job_id: string
          opened_at: string | null
          sent_at: string | null
          status: string
          token: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          candidate_id: string
          company_id: string
          consent_given_at?: string | null
          consent_version?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          job_id: string
          opened_at?: string | null
          sent_at?: string | null
          status?: string
          token: string
        }
        Update: {
          application_id?: string
          candidate_id?: string
          company_id?: string
          consent_given_at?: string | null
          consent_version?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          job_id?: string
          opened_at?: string | null
          sent_at?: string | null
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_comparison_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_competency_weights: {
        Row: {
          company_id: string
          competency_key: string
          created_at: string
          id: string
          is_required: boolean
          job_id: string
          minimum_score: number | null
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competency_key: string
          created_at?: string
          id?: string
          is_required?: boolean
          job_id: string
          minimum_score?: number | null
          updated_at?: string
          weight?: number
        }
        Update: {
          company_id?: string
          competency_key?: string
          created_at?: string
          id?: string
          is_required?: boolean
          job_id?: string
          minimum_score?: number | null
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "job_competency_weights_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_competency_weights_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_comparison_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_competency_weights_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          assessment_package_id: string | null
          behavior_target_profile_json: NonNullable<Json>
          company_id: string
          composite_scoring_config_json: Json | null
          created_at: string
          created_by: string | null
          department: string | null
          description: string | null
          employment_type: string | null
          id: string
          interpretation_policy_json: Json | null
          location: string | null
          motivation_target_profile_json: NonNullable<Json>
          passing_score: number | null
          recommendation_policy_json: Json | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_package_id?: string | null
          behavior_target_profile_json?: NonNullable<Json>
          company_id: string
          composite_scoring_config_json?: Json | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          employment_type?: string | null
          id?: string
          interpretation_policy_json?: Json | null
          location?: string | null
          motivation_target_profile_json?: NonNullable<Json>
          passing_score?: number | null
          recommendation_policy_json?: Json | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assessment_package_id?: string | null
          behavior_target_profile_json?: NonNullable<Json>
          company_id?: string
          composite_scoring_config_json?: Json | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          employment_type?: string | null
          id?: string
          interpretation_policy_json?: Json | null
          location?: string | null
          motivation_target_profile_json?: NonNullable<Json>
          passing_score?: number | null
          recommendation_policy_json?: Json | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_assessment_package_id_fkey"
            columns: ["assessment_package_id"]
            isOneToOne: false
            referencedRelation: "assessment_package_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_assessment_package_id_fkey"
            columns: ["assessment_package_id"]
            isOneToOne: false
            referencedRelation: "assessment_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      norm_scale_definitions: {
        Row: {
          conversion_method: string
          created_at: string
          id: string
          norm_set_id: string
          parameters_json: NonNullable<Json>
          scale_code: string
          score_basis: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conversion_method: string
          created_at?: string
          id?: string
          norm_set_id: string
          parameters_json: NonNullable<Json>
          scale_code: string
          score_basis: string
          updated_at?: string
        }
        Update: {
          conversion_method?: string
          created_at?: string
          id?: string
          norm_set_id?: string
          parameters_json?: NonNullable<Json>
          scale_code?: string
          score_basis?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "norm_scale_definitions_norm_set_id_fkey"
            columns: ["norm_set_id"]
            isOneToOne: false
            referencedRelation: "norm_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      norm_sets: {
        Row: {
          code: string
          country_code: string | null
          created_at: string
          created_by: string | null
          id: string
          locale: string | null
          methodology: string
          population_json: NonNullable<Json>
          published_at: string | null
          sample_size: number
          source_reference: string | null
          status: string
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          code: string
          country_code?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          locale?: string | null
          methodology: string
          population_json?: NonNullable<Json>
          published_at?: string | null
          sample_size: number
          source_reference?: string | null
          status?: string
          title: string
          updated_at?: string
          version: number
        }
        Update: {
          code?: string
          country_code?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          locale?: string | null
          methodology?: string
          population_json?: NonNullable<Json>
          published_at?: string | null
          sample_size?: number
          source_reference?: string | null
          status?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "norm_sets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_audit_logs: {
        Row: {
          action: string
          actor_role: string
          actor_user_id: string
          company_id: string | null
          created_at: string
          id: string
          metadata_json: NonNullable<Json>
          reason: string | null
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role: string
          actor_user_id: string
          company_id?: string | null
          created_at?: string
          id?: string
          metadata_json?: NonNullable<Json>
          reason?: string | null
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_role?: string
          actor_user_id?: string
          company_id?: string | null
          created_at?: string
          id?: string
          metadata_json?: NonNullable<Json>
          reason?: string | null
          target_id?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_audit_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_company_notes: {
        Row: {
          author_user_id: string
          company_id: string
          created_at: string
          id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          company_id: string
          created_at?: string
          id?: string
          note: string
        }
        Update: {
          author_user_id?: string
          company_id?: string
          created_at?: string
          id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_company_notes_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_company_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_users: {
        Row: {
          created_at: string
          created_by: string | null
          role: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          role: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_users_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      questions: {
        Row: {
          competency_key: string | null
          created_at: string
          description: string | null
          difficulty: string | null
          id: string
          media_url: string | null
          order_index: number
          points: number
          question_type: string
          scoring_config_json: Json | null
          scoring_model: string | null
          section_id: string
          settings_json: NonNullable<Json>
          text: string
        }
        ComputedFields: never
        Insert: {
          competency_key?: string | null
          created_at?: string
          description?: string | null
          difficulty?: string | null
          id?: string
          media_url?: string | null
          order_index?: number
          points?: number
          question_type: string
          scoring_config_json?: Json | null
          scoring_model?: string | null
          section_id: string
          settings_json?: NonNullable<Json>
          text: string
        }
        Update: {
          competency_key?: string | null
          created_at?: string
          description?: string | null
          difficulty?: string | null
          id?: string
          media_url?: string | null
          order_index?: number
          points?: number
          question_type?: string
          scoring_config_json?: Json | null
          scoring_model?: string | null
          section_id?: string
          settings_json?: NonNullable<Json>
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "test_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      scoring_jobs: {
        Row: {
          attempts: number
          available_at: string
          company_id: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          expected_revision: number
          id: string
          invitation_id: string
          locked_at: string | null
          locked_by: string | null
          locked_until: string | null
          max_attempts: number
          parent_id: string
          result_revision: number | null
          scope: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          company_id: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          expected_revision: number
          id?: string
          invitation_id: string
          locked_at?: string | null
          locked_by?: string | null
          locked_until?: string | null
          max_attempts?: number
          parent_id: string
          result_revision?: number | null
          scope: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          available_at?: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          expected_revision?: number
          id?: string
          invitation_id?: string
          locked_at?: string | null
          locked_by?: string | null
          locked_until?: string | null
          max_attempts?: number
          parent_id?: string
          result_revision?: number | null
          scope?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scoring_jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      scoring_recalculation_history: {
        Row: {
          actor_id: string | null
          company_id: string
          completed_at: string | null
          error_message: string | null
          id: string
          new_aggregate_json: Json | null
          new_engine_version: string | null
          new_result_json: Json | null
          new_revision: number | null
          new_schema_version: string | null
          previous_aggregate_json: Json | null
          previous_engine_version: string | null
          previous_result_json: Json | null
          previous_revision: number | null
          previous_schema_version: string | null
          reason: string
          recalculated_at: string
          scope: string
          session_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          company_id: string
          completed_at?: string | null
          error_message?: string | null
          id?: string
          new_aggregate_json?: Json | null
          new_engine_version?: string | null
          new_result_json?: Json | null
          new_revision?: number | null
          new_schema_version?: string | null
          previous_aggregate_json?: Json | null
          previous_engine_version?: string | null
          previous_result_json?: Json | null
          previous_revision?: number | null
          previous_schema_version?: string | null
          reason: string
          recalculated_at?: string
          scope: string
          session_id: string
          status?: string
        }
        Update: {
          actor_id?: string | null
          company_id?: string
          completed_at?: string | null
          error_message?: string | null
          id?: string
          new_aggregate_json?: Json | null
          new_engine_version?: string | null
          new_result_json?: Json | null
          new_revision?: number | null
          new_schema_version?: string | null
          previous_aggregate_json?: Json | null
          previous_engine_version?: string | null
          previous_result_json?: Json | null
          previous_revision?: number | null
          previous_schema_version?: string | null
          reason?: string
          recalculated_at?: string
          scope?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "scoring_recalculation_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scoring_recalculation_history_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      shortlist_candidates: {
        Row: {
          application_id: string
          created_at: string
          id: string
          note: string | null
          position: number | null
          shortlist_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          id?: string
          note?: string | null
          position?: number | null
          shortlist_id: string
        }
        Update: {
          application_id?: string
          created_at?: string
          id?: string
          note?: string | null
          position?: number | null
          shortlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shortlist_candidates_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shortlist_candidates_shortlist_id_fkey"
            columns: ["shortlist_id"]
            isOneToOne: false
            referencedRelation: "shortlists"
            referencedColumns: ["id"]
          },
        ]
      }
      shortlists: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          job_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id: string
          title: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "shortlists_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shortlists_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shortlists_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_comparison_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shortlists_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      system_cities: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      test_results: {
        Row: {
          application_id: string
          candidate_id: string
          created_at: string
          id: string
          level: string | null
          max_score: number | null
          percentage: number | null
          raw_score: number | null
          recalculated_at: string | null
          requires_review: boolean
          scored_at: string | null
          scoring_engine_version: string | null
          scoring_result_json: Json | null
          scoring_revision: number
          scoring_schema_version: string | null
          session_id: string
          summary: string | null
          test_version_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          candidate_id: string
          created_at?: string
          id?: string
          level?: string | null
          max_score?: number | null
          percentage?: number | null
          raw_score?: number | null
          recalculated_at?: string | null
          requires_review?: boolean
          scored_at?: string | null
          scoring_engine_version?: string | null
          scoring_result_json?: Json | null
          scoring_revision?: number
          scoring_schema_version?: string | null
          session_id: string
          summary?: string | null
          test_version_id: string
        }
        Update: {
          application_id?: string
          candidate_id?: string
          created_at?: string
          id?: string
          level?: string | null
          max_score?: number | null
          percentage?: number | null
          raw_score?: number | null
          recalculated_at?: string | null
          requires_review?: boolean
          scored_at?: string | null
          scoring_engine_version?: string | null
          scoring_result_json?: Json | null
          scoring_revision?: number
          scoring_schema_version?: string | null
          session_id?: string
          summary?: string | null
          test_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_results_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_results_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_results_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_results_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "test_results_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "test_results_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      test_sections: {
        Row: {
          created_at: string
          description: string | null
          id: string
          order_index: number
          settings_json: NonNullable<Json>
          test_version_id: string
          time_limit_minutes: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          order_index?: number
          settings_json?: NonNullable<Json>
          test_version_id: string
          time_limit_minutes?: number | null
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          order_index?: number
          settings_json?: NonNullable<Json>
          test_version_id?: string
          time_limit_minutes?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_sections_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "test_sections_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "test_sections_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      test_sessions: {
        Row: {
          active_client_id_hash: string | null
          active_device_id_hash: string | null
          application_id: string
          candidate_id: string
          completed_at: string | null
          created_at: string
          deadline_at: string | null
          id: string
          last_heartbeat_at: string | null
          lease_expires_at: string | null
          max_score: number | null
          package_contributes_to_overall: boolean | null
          package_id: string | null
          package_is_required: boolean | null
          package_order_index: number | null
          package_passing_score: number | null
          package_weight: number | null
          percentage: number | null
          score: number | null
          started_at: string | null
          status: string
          submission_reason: string | null
          test_version_id: string
          time_spent_seconds: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_client_id_hash?: string | null
          active_device_id_hash?: string | null
          application_id: string
          candidate_id: string
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          id?: string
          last_heartbeat_at?: string | null
          lease_expires_at?: string | null
          max_score?: number | null
          package_contributes_to_overall?: boolean | null
          package_id?: string | null
          package_is_required?: boolean | null
          package_order_index?: number | null
          package_passing_score?: number | null
          package_weight?: number | null
          percentage?: number | null
          score?: number | null
          started_at?: string | null
          status?: string
          submission_reason?: string | null
          test_version_id: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Update: {
          active_client_id_hash?: string | null
          active_device_id_hash?: string | null
          application_id?: string
          candidate_id?: string
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          id?: string
          last_heartbeat_at?: string | null
          lease_expires_at?: string | null
          max_score?: number | null
          package_contributes_to_overall?: boolean | null
          package_id?: string | null
          package_is_required?: boolean | null
          package_order_index?: number | null
          package_passing_score?: number | null
          package_weight?: number | null
          percentage?: number | null
          score?: number | null
          started_at?: string | null
          status?: string
          submission_reason?: string | null
          test_version_id?: string
          time_spent_seconds?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_sessions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "candidate_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "assessment_package_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "assessment_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["latest_version_id"]
          },
          {
            foreignKeyName: "test_sessions_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["published_version_id"]
          },
          {
            foreignKeyName: "test_sessions_test_version_id_fkey"
            columns: ["test_version_id"]
            isOneToOne: false
            referencedRelation: "test_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      test_templates: {
        Row: {
          category: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_system: boolean
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      test_versions: {
        Row: {
          archived_at: string | null
          assessment_domain: string
          builder_revision: number
          created_at: string
          description: string | null
          duration_minutes: number | null
          id: string
          instructions: string | null
          published_at: string | null
          result_shape: string
          scoring_config_json: NonNullable<Json>
          scoring_schema_version: string
          settings_json: NonNullable<Json>
          status: string
          test_template_id: string
          title: string
          updated_at: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          assessment_domain?: string
          builder_revision?: number
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          instructions?: string | null
          published_at?: string | null
          result_shape?: string
          scoring_config_json?: NonNullable<Json>
          scoring_schema_version?: string
          settings_json?: NonNullable<Json>
          status?: string
          test_template_id: string
          title: string
          updated_at?: string
          version_number?: number
        }
        Update: {
          archived_at?: string | null
          assessment_domain?: string
          builder_revision?: number
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          instructions?: string | null
          published_at?: string | null
          result_shape?: string
          scoring_config_json?: NonNullable<Json>
          scoring_schema_version?: string
          settings_json?: NonNullable<Json>
          status?: string
          test_template_id?: string
          title?: string
          updated_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "test_versions_test_template_id_fkey"
            columns: ["test_template_id"]
            isOneToOne: false
            referencedRelation: "test_template_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_versions_test_template_id_fkey"
            columns: ["test_template_id"]
            isOneToOne: false
            referencedRelation: "test_templates"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      assessment_package_list: {
        Row: {
          company_id: string | null
          duration_minutes: number | null
          id: string | null
          is_system: boolean | null
          required_count: number | null
          test_count: number | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "assessment_packages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assessment_list: {
        Row: {
          assessment_package_title: string | null
          average_fit_score: number | null
          company_id: string | null
          completed_count: number | null
          id: string | null
          participant_count: number | null
          status: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "employee_assessments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_comparison_filters: {
        Row: {
          company_id: string | null
          departments: string[] | null
          id: string | null
          role_titles: string[] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "employee_assessments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      job_comparison_summary: {
        Row: {
          average_fit_score: number | null
          company_id: string | null
          completed_count: number | null
          id: string | null
          participant_count: number | null
          shortlisted_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      test_template_list: {
        Row: {
          category: string | null
          company_id: string | null
          has_draft: boolean | null
          id: string | null
          is_system: boolean | null
          latest_version_id: string | null
          latest_version_number: number | null
          latest_version_status: string | null
          published_version_id: string | null
          published_version_number: number | null
          published_version_status: string | null
          status: string | null
          title: string | null
          updated_at: string | null
          version_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "test_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_application_to_shortlist: {
        Args: {
          target_application_id: string
          target_company_id: string
          target_job_id: string
        }
        Returns: string
      }
      apply_talvia_import_content_blocks_v2: {
        Args: { import_document: Json; target_version_id: string }
        Returns: undefined
      }
      apply_talvia_import_content_blocks_v2_pre_remediation: {
        Args: { import_document: Json; target_version_id: string }
        Returns: undefined
      }
      apply_talvia_import_remediation_v2: {
        Args: { import_document: Json; target_version_id: string }
        Returns: undefined
      }
      apply_talvia_scoring_v2: {
        Args: { import_document: Json; target_version_id: string }
        Returns: undefined
      }
      apply_talvia_scoring_v2_pre_attention: {
        Args: { import_document: Json; target_version_id: string }
        Returns: undefined
      }
      apply_talvia_scoring_v2_pre_sjt: {
        Args: { import_document: Json; target_version_id: string }
        Returns: undefined
      }
      archive_old_test_version: {
        Args: {
          acting_platform_role?: string
          acting_user_id: string
          target_template_id: string
          target_version_id: string
        }
        Returns: Json
      }
      backfill_employee_assessment_dimensions: {
        Args: {
          p_dimensions: Json
          p_expected_revision: number
          p_parent_id: string
        }
        Returns: Json
      }
      bulk_invite_candidates_to_job: {
        Args: {
          candidate_rows: Json
          invitation_expires_at?: string
          target_company_id: string
          target_job_id: string
        }
        Returns: {
          candidate_email: string
          created_application_id: string
          created_candidate_id: string
          created_invitation_id: string
          detail: string
          invitation_token: string
          outcome: string
          row_number: number
        }[]
      }
      can_manage_company_resources: {
        Args: { target_company_id: string }
        Returns: boolean
      }
      cancel_candidate_assessment: {
        Args: { target_application_id: string; target_company_id: string }
        Returns: undefined
      }
      cancel_employee_assessment: {
        Args: { target_company_id: string; target_participant_id: string }
        Returns: undefined
      }
      claim_scoring_jobs: {
        Args: {
          p_lease_seconds?: number
          p_limit?: number
          p_worker_id: string
        }
        Returns: Json
      }
      clone_published_test_version: {
        Args: {
          acting_user_id: string
          source_version_id: string
          target_company_id: string
          target_template_id: string
        }
        Returns: Json
      }
      commit_builder_delta_v2: {
        Args: {
          acting_user_id: string
          client_payload_hash: string
          delta: Json
          expected_revision: number
          request_id: string
          target_company_id: string
          target_template_id: string
          target_version_id: string
        }
        Returns: Json
      }
      company_can_access_system_package: {
        Args: { target_company_id: string; target_package_id: string }
        Returns: boolean
      }
      company_can_access_system_test: {
        Args: { target_company_id: string; target_template_id: string }
        Returns: boolean
      }
      company_can_create_custom_tests: {
        Args: { target_company_id: string }
        Returns: boolean
      }
      complete_assessment_session_v2: {
        Args: {
          p_client_id: string
          p_device_id: string
          p_scope: string
          p_session_id: string
          p_token: string
        }
        Returns: Json
      }
      control_assessment_session_lease_v2: {
        Args: {
          p_client_id: string
          p_device_id: string
          p_operation: string
          p_payload?: Json
          p_scope: string
          p_session_id: string
          p_token: string
        }
        Returns: Json
      }
      create_first_company: {
        Args: { company_name: string; profile_full_name?: string }
        Returns: string
      }
      current_user_can_access_system_package: {
        Args: { target_package_id: string }
        Returns: boolean
      }
      current_user_can_access_system_test: {
        Args: { target_template_id: string }
        Returns: boolean
      }
      current_user_has_historical_test_template_access: {
        Args: { target_test_template_id: string }
        Returns: boolean
      }
      current_user_has_historical_test_version_access: {
        Args: { target_test_version_id: string }
        Returns: boolean
      }
      delete_unused_archived_system_test: {
        Args: {
          acting_user_id: string
          acting_user_role: string
          target_template_id: string
        }
        Returns: Json
      }
      enqueue_scoring_job: {
        Args: {
          p_invitation_id: string
          p_parent_id: string
          p_retry_failed?: boolean
          p_scope: string
        }
        Returns: Json
      }
      finish_scoring_job: {
        Args: {
          p_error_code?: string
          p_job_id: string
          p_success: boolean
          p_worker_id: string
        }
        Returns: Json
      }
      get_accessible_system_package_ids: {
        Args: { target_company_id: string }
        Returns: {
          package_id: string
        }[]
      }
      has_published_system_test_version: {
        Args: { target_template_id: string }
        Returns: boolean
      }
      has_supported_competency_effects: {
        Args: { effects: Json }
        Returns: boolean
      }
      import_company_test_v1: {
        Args: {
          import_document: Json
          target_company_id: string
          target_created_by: string
        }
        Returns: {
          created_template_id: string
          created_version_id: string
        }[]
      }
      import_company_test_v2: {
        Args: {
          import_document: Json
          target_company_id: string
          target_created_by: string
        }
        Returns: {
          created_template_id: string
          created_version_id: string
        }[]
      }
      import_system_test_v1: {
        Args: {
          import_document: Json
          target_created_by: string
          target_template_id: string
        }
        Returns: {
          created_template_id: string
          created_version_id: string
        }[]
      }
      import_system_test_v2: {
        Args: {
          import_document: Json
          target_created_by: string
          target_template_id: string
        }
        Returns: {
          created_template_id: string
          created_version_id: string
        }[]
      }
      insert_talvia_test_content_v1: {
        Args: { target_version_id: string; test_data: Json }
        Returns: undefined
      }
      insert_talvia_test_content_v1_pre_choice_option_shuffle: {
        Args: { target_version_id: string; test_data: Json }
        Returns: undefined
      }
      insert_talvia_test_content_v1_pre_multiple_choice: {
        Args: { target_version_id: string; test_data: Json }
        Returns: undefined
      }
      invite_candidate_to_job: {
        Args: {
          candidate_city?: string
          candidate_email: string
          candidate_full_name: string
          candidate_phone?: string
          candidate_source?: string
          invitation_expires_at?: string
          target_company_id: string
          target_job_id: string
        }
        Returns: {
          created_application_id: string
          created_candidate_id: string
          created_invitation_id: string
          invitation_token: string
        }[]
      }
      invite_employee_to_assessment: {
        Args: {
          employee_department?: string
          employee_email: string
          employee_full_name: string
          employee_phone?: string
          employee_role_title?: string
          invitation_expires_at?: string
          target_company_id: string
          target_employee_assessment_id: string
        }
        Returns: {
          created_employee_id: string
          created_invitation_id: string
          created_participant_id: string
          invitation_token: string
        }[]
      }
      is_company_admin: {
        Args: { target_company_id: string }
        Returns: boolean
      }
      is_company_member: {
        Args: { target_company_id: string }
        Returns: boolean
      }
      is_company_owner: {
        Args: { target_company_id: string }
        Returns: boolean
      }
      list_company_assessment_packages: {
        Args: { target_company_id: string }
        Returns: {
          company_id: string | null
          duration_minutes: number | null
          id: string | null
          is_system: boolean | null
          required_count: number | null
          test_count: number | null
          title: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "assessment_package_list"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_company_members: {
        Args: { target_company_id: string }
        Returns: {
          created_at: string
          email: string
          full_name: string
          role: string
          status: string
          user_id: string
        }[]
      }
      list_company_test_templates: {
        Args: { target_company_id: string }
        Returns: {
          category: string | null
          company_id: string | null
          has_draft: boolean | null
          id: string | null
          is_system: boolean | null
          latest_version_id: string | null
          latest_version_number: number | null
          latest_version_status: string | null
          published_version_id: string | null
          published_version_number: number | null
          published_version_status: string | null
          status: string | null
          title: string | null
          updated_at: string | null
          version_count: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "test_template_list"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_my_company_memberships: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          company_name: string
          role: string
        }[]
      }
      lock_builder_version_v2: {
        Args: {
          acting_user_id: string
          target_company_id: string
          target_template_id: string
          target_version_id: string
        }
        Returns: {
          archived_at: string | null
          assessment_domain: string
          builder_revision: number
          created_at: string
          description: string | null
          duration_minutes: number | null
          id: string
          instructions: string | null
          published_at: string | null
          result_shape: string
          scoring_config_json: NonNullable<Json>
          scoring_schema_version: string
          settings_json: NonNullable<Json>
          status: string
          test_template_id: string
          title: string
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "test_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      normalize_assessment_answer_v2: {
        Args: { p_draft: Json; p_finalize: boolean; p_question_id: string }
        Returns: Json
      }
      package_can_use_test_version: {
        Args: { target_package_id: string; target_test_version_id: string }
        Returns: boolean
      }
      persist_scoring_snapshot: {
        Args: {
          p_audit?: Json
          p_expected_revision: number
          p_parent_id: string
          p_scope: string
          p_snapshot: Json
        }
        Returns: Json
      }
      prepare_employee_assessment_sessions: {
        Args: { target_participant_id: string }
        Returns: undefined
      }
      publish_builder_version_v2: {
        Args: {
          acting_user_id: string
          expected_revision: number
          request_id: string
          target_company_id: string
          target_template_id: string
          target_version_id: string
          version_title: string
        }
        Returns: Json
      }
      read_assessment_section_navigation_v3: {
        Args: {
          p_cached_section_id?: string
          p_cached_version_id?: string
          p_mode?: string
          p_review?: boolean
          p_scope: string
          p_section_index: number
          p_session_id: string
          p_token: string
        }
        Returns: Json
      }
      read_assessment_section_v2: {
        Args: {
          p_review?: boolean
          p_scope: string
          p_section_index?: number
          p_session_id: string
          p_token: string
        }
        Returns: Json
      }
      read_assessment_test_overview_v2: {
        Args: { p_scope: string; p_session_id: string; p_token: string }
        Returns: Json
      }
      read_builder_snapshot_v2: {
        Args: {
          acting_user_id: string
          target_company_id: string
          target_template_id: string
          target_version_id: string
        }
        Returns: Json
      }
      replace_assessment_package_tests: {
        Args: { package_tests: Json; target_package_id: string }
        Returns: undefined
      }
      replace_employee_assessment_dimensions: {
        Args: {
          p_dimensions: Json
          p_expected_revision: number
          p_parent_id: string
          p_replace_existing?: boolean
        }
        Returns: Json
      }
      replace_system_assessment_package_tests: {
        Args: { package_tests: Json; target_package_id: string }
        Returns: undefined
      }
      revert_unused_system_test_version_to_draft: {
        Args: {
          acting_user_id: string
          acting_user_role: string
          target_template_id: string
          target_version_id: string
        }
        Returns: Json
      }
      save_assessment_answer_v2: {
        Args: {
          p_client_id: string
          p_device_id: string
          p_draft: Json
          p_finalize?: boolean
          p_question_id: string
          p_scope: string
          p_session_id: string
          p_time_spent_seconds?: number
          p_token: string
        }
        Returns: Json
      }
      save_assessment_section_v2: {
        Args: {
          p_answers: Json
          p_client_id: string
          p_device_id: string
          p_direction?: string
          p_scope: string
          p_section_id: string
          p_session_id: string
          p_token: string
        }
        Returns: Json
      }
      save_builder_delta_v2: {
        Args: {
          acting_user_id: string
          delta: Json
          expected_revision: number
          request_id: string
          target_company_id: string
          target_template_id: string
          target_version_id: string
        }
        Returns: Json
      }
      touch_builder_content_revision: {
        Args: { target_version_id: string }
        Returns: undefined
      }
      try_persist_queued_scoring_snapshot: {
        Args: {
          p_audit?: Json
          p_expected_revision: number
          p_job_id: string
          p_parent_id: string
          p_scope: string
          p_snapshot: Json
          p_worker_id: string
        }
        Returns: Json
      }
      try_persist_scoring_snapshot: {
        Args: {
          p_audit?: Json
          p_expected_revision: number
          p_parent_id: string
          p_scope: string
          p_snapshot: Json
        }
        Returns: Json
      }
      validate_forced_choice_answer_payload: {
        Args: {
          target_answer_json: Json
          target_answer_text: string
          target_is_correct: boolean
          target_points_awarded: number
          target_question_id: string
          target_selected_option_id: string
        }
        Returns: undefined
      }
      validate_multiple_choice_answer_payload: {
        Args: {
          target_answer_json: Json
          target_answer_text: string
          target_is_correct: boolean
          target_points_awarded: number
          target_question_id: string
          target_raw_score: number
          target_selected_option_id: string
        }
        Returns: undefined
      }
      validate_multiple_choice_question_definition: {
        Args: { target_question_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
