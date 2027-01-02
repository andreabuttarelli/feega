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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      account_deletions: {
        Row: {
          deleted_at: string
          id: string
          orgs_deleted: number
          orgs_kept: number
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          id?: string
          orgs_deleted: number
          orgs_kept: number
        }
        Update: {
          deleted_at?: string
          id?: string
          orgs_deleted?: number
          orgs_kept?: number
        }
        Relationships: []
      }
      account_strikes: {
        Row: {
          created_at: string
          id: string
          org_id: string | null
          reason: string
          report_id: string
          revoked_at: string | null
          user_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id?: string | null
          reason: string
          report_id: string
          revoked_at?: string | null
          user_id: string
          weight: number
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string | null
          reason?: string
          report_id?: string
          revoked_at?: string | null
          user_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "account_strikes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "account_strikes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "account_strikes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_strikes_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "content_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_accounts: {
        Row: {
          brand_id: string
          created_at: string
          currency: string
          external_account_id: string
          facebook_page_id: string | null
          id: string
          instagram_actor_id: string | null
          name: string | null
          org_id: string
          platform: string
          status: string
          timezone: string | null
          updated_at: string
          zernio_ad_account_id: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          created_at?: string
          currency: string
          external_account_id: string
          facebook_page_id?: string | null
          id?: string
          instagram_actor_id?: string | null
          name?: string | null
          org_id: string
          platform?: string
          status?: string
          timezone?: string | null
          updated_at?: string
          zernio_ad_account_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          currency?: string
          external_account_id?: string
          facebook_page_id?: string | null
          id?: string
          instagram_actor_id?: string | null
          name?: string | null
          org_id?: string
          platform?: string
          status?: string
          timezone?: string | null
          updated_at?: string
          zernio_ad_account_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_accounts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ad_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ad_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_campaigns: {
        Row: {
          actor_id: string | null
          actor_kind: string
          ad_account_id: string
          agent_key: string | null
          approved_at: string | null
          approved_by: string | null
          brand_id: string
          budget_amount: number
          budget_type: string
          created_at: string
          ends_at: string | null
          error: string | null
          external_campaign_id: string | null
          id: string
          name: string
          objective: string
          org_id: string
          parent_campaign_id: string | null
          placements: Json | null
          starts_at: string | null
          status: string
          targeting: Json | null
          updated_at: string
          zernio_campaign_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          ad_account_id: string
          agent_key?: string | null
          approved_at?: string | null
          approved_by?: string | null
          brand_id: string
          budget_amount: number
          budget_type: string
          created_at?: string
          ends_at?: string | null
          error?: string | null
          external_campaign_id?: string | null
          id?: string
          name: string
          objective: string
          org_id: string
          parent_campaign_id?: string | null
          placements?: Json | null
          starts_at?: string | null
          status?: string
          targeting?: Json | null
          updated_at?: string
          zernio_campaign_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          ad_account_id?: string
          agent_key?: string | null
          approved_at?: string | null
          approved_by?: string | null
          brand_id?: string
          budget_amount?: number
          budget_type?: string
          created_at?: string
          ends_at?: string | null
          error?: string | null
          external_campaign_id?: string | null
          id?: string
          name?: string
          objective?: string
          org_id?: string
          parent_campaign_id?: string | null
          placements?: Json | null
          starts_at?: string | null
          status?: string
          targeting?: Json | null
          updated_at?: string
          zernio_campaign_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_campaigns_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ad_campaigns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ad_campaigns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_parent_campaign_id_fkey"
            columns: ["parent_campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_creatives: {
        Row: {
          call_to_action: string | null
          campaign_id: string
          created_at: string
          description: string | null
          destination_url: string | null
          external_creative_id: string | null
          headline: string | null
          id: string
          media: Json | null
          org_id: string
          post_id: string | null
          primary_text: string | null
          rejection_reason: string | null
          status: string
          updated_at: string
          variant_of: string | null
        }
        ComputedFields: never
        Insert: {
          call_to_action?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          destination_url?: string | null
          external_creative_id?: string | null
          headline?: string | null
          id?: string
          media?: Json | null
          org_id: string
          post_id?: string | null
          primary_text?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
          variant_of?: string | null
        }
        Update: {
          call_to_action?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          destination_url?: string | null
          external_creative_id?: string | null
          headline?: string | null
          id?: string
          media?: Json | null
          org_id?: string
          post_id?: string | null
          primary_text?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
          variant_of?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_creatives_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_creatives_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ad_creatives_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ad_creatives_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_creatives_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_creatives_variant_of_fkey"
            columns: ["variant_of"]
            isOneToOne: false
            referencedRelation: "ad_creatives"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_internal_devices: {
        Row: {
          added_at: string
          device_id: string
          label: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          device_id: string
          label: string
        }
        Update: {
          added_at?: string
          device_id?: string
          label?: string
        }
        Relationships: []
      }
      agent_actions: {
        Row: {
          args: NonNullable<Json>
          client: string
          created_at: string
          detail: string
          duration_ms: number
          id: string
          org_id: string
          project_id: string
          result: string
          tool: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          args?: NonNullable<Json>
          client: string
          created_at?: string
          detail?: string
          duration_ms?: number
          id?: string
          org_id: string
          project_id: string
          result: string
          tool: string
          user_id: string
        }
        Update: {
          args?: NonNullable<Json>
          client?: string
          created_at?: string
          detail?: string
          duration_ms?: number
          id?: string
          org_id?: string
          project_id?: string
          result?: string
          tool?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "agent_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "agent_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_actions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_calls: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          billed_credits: number | null
          billing_scope: string
          brand_id: string | null
          cached_tokens: number | null
          completion_tokens: number | null
          cost_usd: number | null
          created_at: string
          error: string | null
          hold_key: string | null
          id: string
          latency_ms: number | null
          model: string | null
          node_id: string | null
          node_run_id: string | null
          operation: string
          org_id: string
          post_id: string | null
          project_id: string | null
          prompt_tokens: number | null
          provider: string
          provider_credits: number | null
          reasoning_tokens: number | null
          request_id: string | null
          status: string
          thread_id: string | null
          total_tokens: number | null
          uncensored: boolean
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          billed_credits?: number | null
          billing_scope?: string
          brand_id?: string | null
          cached_tokens?: number | null
          completion_tokens?: number | null
          cost_usd?: number | null
          created_at?: string
          error?: string | null
          hold_key?: string | null
          id?: string
          latency_ms?: number | null
          model?: string | null
          node_id?: string | null
          node_run_id?: string | null
          operation: string
          org_id: string
          post_id?: string | null
          project_id?: string | null
          prompt_tokens?: number | null
          provider: string
          provider_credits?: number | null
          reasoning_tokens?: number | null
          request_id?: string | null
          status: string
          thread_id?: string | null
          total_tokens?: number | null
          uncensored?: boolean
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          billed_credits?: number | null
          billing_scope?: string
          brand_id?: string | null
          cached_tokens?: number | null
          completion_tokens?: number | null
          cost_usd?: number | null
          created_at?: string
          error?: string | null
          hold_key?: string | null
          id?: string
          latency_ms?: number | null
          model?: string | null
          node_id?: string | null
          node_run_id?: string | null
          operation?: string
          org_id?: string
          post_id?: string | null
          project_id?: string | null
          prompt_tokens?: number | null
          provider?: string
          provider_credits?: number | null
          reasoning_tokens?: number | null
          request_id?: string | null
          status?: string
          thread_id?: string | null
          total_tokens?: number | null
          uncensored?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "ai_calls_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_billing_scope_fkey"
            columns: ["billing_scope"]
            isOneToOne: false
            referencedRelation: "billing_scopes"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "ai_calls_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_node_run_id_fkey"
            columns: ["node_run_id"]
            isOneToOne: false
            referencedRelation: "node_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ai_calls_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ai_calls_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_calls_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_models: {
        Row: {
          catalogue: string
          context_length: number | null
          created_at: string
          expires_at: string | null
          id: string
          input_modalities: string[]
          intelligence_index: number | null
          label: string | null
          output_modalities: string[]
          param_schema: NonNullable<Json>
          pricing: NonNullable<Json>
          provider: string
          released_at: string | null
          supported_parameters: string[]
          supported_resolutions: string[]
          synced_at: string
          uncensored: boolean
          wire_spec: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          catalogue?: string
          context_length?: number | null
          created_at?: string
          expires_at?: string | null
          id: string
          input_modalities?: string[]
          intelligence_index?: number | null
          label?: string | null
          output_modalities?: string[]
          param_schema?: NonNullable<Json>
          pricing?: NonNullable<Json>
          provider?: string
          released_at?: string | null
          supported_parameters?: string[]
          supported_resolutions?: string[]
          synced_at?: string
          uncensored?: boolean
          wire_spec?: NonNullable<Json>
        }
        Update: {
          catalogue?: string
          context_length?: number | null
          created_at?: string
          expires_at?: string | null
          id?: string
          input_modalities?: string[]
          intelligence_index?: number | null
          label?: string | null
          output_modalities?: string[]
          param_schema?: NonNullable<Json>
          pricing?: NonNullable<Json>
          provider?: string
          released_at?: string | null
          supported_parameters?: string[]
          supported_resolutions?: string[]
          synced_at?: string
          uncensored?: boolean
          wire_spec?: NonNullable<Json>
        }
        Relationships: []
      }
      ai_request_holds: {
        Row: {
          closed_at: string | null
          created_at: string
          forwarded_at: string | null
          millicredits: number | null
          model: string
          org_id: string
          progress_millicredits: number
          project_id: string | null
          request_id: string
          reserved: number
          spent_by: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          forwarded_at?: string | null
          millicredits?: number | null
          model: string
          org_id: string
          progress_millicredits?: number
          project_id?: string | null
          request_id: string
          reserved: number
          spent_by?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          forwarded_at?: string | null
          millicredits?: number | null
          model?: string
          org_id?: string
          progress_millicredits?: number
          project_id?: string | null
          request_id?: string
          reserved?: number
          spent_by?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_request_holds_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ai_request_holds_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ai_request_holds_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_carry: {
        Row: {
          millicredits: number
          org_id: string
        }
        ComputedFields: never
        Insert: {
          millicredits?: number
          org_id: string
        }
        Update: {
          millicredits?: number
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_carry_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ai_usage_carry_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "ai_usage_carry_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      allowed_email_domains: {
        Row: {
          created_at: string
          domain: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
        }
        Update: {
          created_at?: string
          domain?: string
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          org_id: string
          revoked_at: string | null
          scopes: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          org_id: string
          revoked_at?: string | null
          scopes?: string[]
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          org_id?: string
          revoked_at?: string | null
          scopes?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "api_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "api_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_accounts: {
        Row: {
          actor_id: string
          actor_kind: string
          agent_key: string | null
          created_at: string
          email: string
          login_url: string
          org_id: string
          project_id: string
          session: NonNullable<Json>
          session_until: string | null
          test_password: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_kind: string
          agent_key?: string | null
          created_at?: string
          email: string
          login_url: string
          org_id: string
          project_id: string
          session?: NonNullable<Json>
          session_until?: string | null
          test_password: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          actor_kind?: string
          agent_key?: string | null
          created_at?: string
          email?: string
          login_url?: string
          org_id?: string
          project_id?: string
          session?: NonNullable<Json>
          session_until?: string | null
          test_password?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_accounts_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      app_subscriptions: {
        Row: {
          config: NonNullable<Json>
          config_key: string
          created_at: string
          host_id: string
          org_id: string
          routine_id: string
          slug: string
          toolkit: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          config_key: string
          created_at?: string
          host_id: string
          org_id: string
          routine_id: string
          slug: string
          toolkit: string
        }
        Update: {
          config?: NonNullable<Json>
          config_key?: string
          created_at?: string
          host_id?: string
          org_id?: string
          routine_id?: string
          slug?: string
          toolkit?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_subscriptions_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      app_trigger_attempts: {
        Row: {
          config_key: string
          created_at: string
          org_id: string
          slug: string
          toolkit: string
        }
        ComputedFields: never
        Insert: {
          config_key: string
          created_at?: string
          org_id: string
          slug: string
          toolkit: string
        }
        Update: {
          config_key?: string
          created_at?: string
          org_id?: string
          slug?: string
          toolkit?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_trigger_attempts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_trigger_attempts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_trigger_attempts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      app_triggers: {
        Row: {
          config_key: string
          connected_account_id: string
          created_at: string
          org_id: string
          slug: string
          toolkit: string
          trigger_id: string
        }
        ComputedFields: never
        Insert: {
          config_key: string
          connected_account_id: string
          created_at?: string
          org_id: string
          slug: string
          toolkit: string
          trigger_id: string
        }
        Update: {
          config_key?: string
          connected_account_id?: string
          created_at?: string
          org_id?: string
          slug?: string
          toolkit?: string
          trigger_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_triggers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_triggers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "app_triggers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          ai_marked: boolean | null
          approved_at: string | null
          brand_id: string | null
          bytes: number | null
          content: string | null
          created_at: string
          duration_s: number | null
          embedding: string | null
          height: number | null
          id: string
          mime_type: string | null
          org_id: string
          project_id: string | null
          proxy_url: string | null
          source: string | null
          source_node_id: string | null
          type: string
          uncensored: boolean
          uncensored_project: boolean
          updated_at: string
          url: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          ai_marked?: boolean | null
          approved_at?: string | null
          brand_id?: string | null
          bytes?: number | null
          content?: string | null
          created_at?: string
          duration_s?: number | null
          embedding?: string | null
          height?: number | null
          id?: string
          mime_type?: string | null
          org_id: string
          project_id?: string | null
          proxy_url?: string | null
          source?: string | null
          source_node_id?: string | null
          type: string
          uncensored?: boolean
          uncensored_project?: boolean
          updated_at?: string
          url?: string | null
          width?: number | null
        }
        Update: {
          ai_marked?: boolean | null
          approved_at?: string | null
          brand_id?: string | null
          bytes?: number | null
          content?: string | null
          created_at?: string
          duration_s?: number | null
          embedding?: string | null
          height?: number | null
          id?: string
          mime_type?: string | null
          org_id?: string
          project_id?: string | null
          proxy_url?: string | null
          source?: string | null
          source_node_id?: string | null
          type?: string
          uncensored?: boolean
          uncensored_project?: boolean
          updated_at?: string
          url?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "assets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "assets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_source_node_fk"
            columns: ["source_node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_scopes: {
        Row: {
          key: string
        }
        ComputedFields: never
        Insert: {
          key: string
        }
        Update: {
          key?: string
        }
        Relationships: []
      }
      billing_signals_sent: {
        Row: {
          kind: string
          org_id: string
          ref: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          org_id: string
          ref: string
          sent_at?: string
        }
        Update: {
          kind?: string
          org_id?: string
          ref?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_signals_sent_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "billing_signals_sent_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "billing_signals_sent_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_store_subscriptions: {
        Row: {
          billing_issue_at: string | null
          cancel_at_period_end: boolean
          expires_at: string | null
          last_event_at_ms: number
          last_event_id: string
          org_id: string
          original_transaction_id: string
          period_type: string
          product_id: string
          status: string
          store: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_issue_at?: string | null
          cancel_at_period_end?: boolean
          expires_at?: string | null
          last_event_at_ms: number
          last_event_id: string
          org_id: string
          original_transaction_id: string
          period_type?: string
          product_id: string
          status: string
          store: string
          updated_at?: string
        }
        Update: {
          billing_issue_at?: string | null
          cancel_at_period_end?: boolean
          expires_at?: string | null
          last_event_at_ms?: number
          last_event_id?: string
          org_id?: string
          original_transaction_id?: string
          period_type?: string
          product_id?: string
          status?: string
          store?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_store_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "billing_store_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "billing_store_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      blocked_email_domains: {
        Row: {
          created_at: string
          domain: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          kind: string
        }
        Update: {
          created_at?: string
          domain?: string
          kind?: string
        }
        Relationships: []
      }
      brand_fonts: {
        Row: {
          brand_id: string
          created_at: string
          google_family: string | null
          id: string
          org_font_id: string | null
          org_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          created_at?: string
          google_family?: string | null
          id?: string
          org_font_id?: string | null
          org_id: string
          role: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          google_family?: string | null
          id?: string
          org_font_id?: string | null
          org_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_fonts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_fonts_org_font_fk"
            columns: ["org_font_id"]
            isOneToOne: false
            referencedRelation: "org_fonts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_fonts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "brand_fonts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "brand_fonts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_pins: {
        Row: {
          brand_id: string
          created_at: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          created_at?: string
          org_id: string
          user_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_pins_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_pins_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "brand_pins_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "brand_pins_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_pins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          content: string | null
          created_at: string
          id: string
          logo_url: string | null
          logos: NonNullable<Json>
          name: string
          org_id: string
          palette: NonNullable<Json>
          short_description: string | null
          slug: string
          updated_at: string
          voice: NonNullable<Json>
          website: string | null
          zernio_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          logos?: NonNullable<Json>
          name: string
          org_id: string
          palette?: NonNullable<Json>
          short_description?: string | null
          slug: string
          updated_at?: string
          voice?: NonNullable<Json>
          website?: string | null
          zernio_profile_id?: string | null
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          logos?: NonNullable<Json>
          name?: string
          org_id?: string
          palette?: NonNullable<Json>
          short_description?: string | null
          slug?: string
          updated_at?: string
          voice?: NonNullable<Json>
          website?: string | null
          zernio_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brands_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "brands_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "brands_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_comments: {
        Row: {
          author_id: string
          body: string
          canvas_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          mentions: string[]
          node_id: string | null
          org_id: string
          parent_id: string | null
          resolved_at: string | null
          time_ms: number | null
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          canvas_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          mentions?: string[]
          node_id?: string | null
          org_id: string
          parent_id?: string | null
          resolved_at?: string | null
          time_ms?: number | null
          x?: number
          y?: number
        }
        Update: {
          author_id?: string
          body?: string
          canvas_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          mentions?: string[]
          node_id?: string | null
          org_id?: string
          parent_id?: string | null
          resolved_at?: string | null
          time_ms?: number | null
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "canvas_comments_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_comments_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "canvas_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_conflicts: {
        Row: {
          actor_id: string | null
          actor_kind: string
          actual_version: number | null
          agent_key: string | null
          attempt: string
          attempted: NonNullable<Json>
          canvas_id: string
          created_at: string
          expected_version: number | null
          id: string
          node_id: string
          org_id: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          winning_event_id: number | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind: string
          actual_version?: number | null
          agent_key?: string | null
          attempt: string
          attempted: NonNullable<Json>
          canvas_id: string
          created_at?: string
          expected_version?: number | null
          id?: string
          node_id: string
          org_id: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          winning_event_id?: number | null
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          actual_version?: number | null
          agent_key?: string | null
          attempt?: string
          attempted?: NonNullable<Json>
          canvas_id?: string
          created_at?: string
          expected_version?: number | null
          id?: string
          node_id?: string
          org_id?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          winning_event_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "canvas_conflicts_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_conflicts_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_conflicts_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_conflicts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_conflicts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_conflicts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_conflicts_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_conflicts_winning_event_id_fkey"
            columns: ["winning_event_id"]
            isOneToOne: false
            referencedRelation: "canvas_events"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_debug_logs: {
        Row: {
          canvas_id: string | null
          created_at: string
          id: number
          kind: string
          org_id: string | null
          props: NonNullable<Json>
          seq: number
          session: string
          t_ms: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          canvas_id?: string | null
          created_at?: string
          id?: never
          kind: string
          org_id?: string | null
          props?: NonNullable<Json>
          seq: number
          session: string
          t_ms: number
          user_id?: string | null
        }
        Update: {
          canvas_id?: string | null
          created_at?: string
          id?: never
          kind?: string
          org_id?: string | null
          props?: NonNullable<Json>
          seq?: number
          session?: string
          t_ms?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "canvas_debug_logs_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_debug_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_debug_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_debug_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_events: {
        Row: {
          actor_id: string | null
          actor_kind: string
          after: Json | null
          agent_key: string | null
          before: Json | null
          canvas_id: string
          created_at: string
          edge_id: string | null
          id: number
          kind: string
          node_id: string | null
          org_id: string
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          after?: Json | null
          agent_key?: string | null
          before?: Json | null
          canvas_id: string
          created_at?: string
          edge_id?: string | null
          id?: number
          kind: string
          node_id?: string | null
          org_id: string
          session_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          after?: Json | null
          agent_key?: string | null
          before?: Json | null
          canvas_id?: string
          created_at?: string
          edge_id?: string | null
          id?: number
          kind?: string
          node_id?: string | null
          org_id?: string
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "canvas_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_events_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_versions: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          canvas_id: string
          created_at: string
          id: string
          name: string
          org_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind: string
          agent_key?: string | null
          canvas_id: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          snapshot: NonNullable<Json>
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          canvas_id?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "canvas_versions_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvas_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      canvases: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          last_edited_at: string
          name: string
          org_id: string
          project_id: string
          share_role: string
          share_token: string | null
          shared_at: string | null
          updated_at: string
          viewport: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_edited_at?: string
          name: string
          org_id: string
          project_id: string
          share_role?: string
          share_token?: string | null
          shared_at?: string | null
          updated_at?: string
          viewport?: Json | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_edited_at?: string
          name?: string
          org_id?: string
          project_id?: string
          share_role?: string
          share_token?: string | null
          shared_at?: string | null
          updated_at?: string
          viewport?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "canvases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "canvases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          ai_call_id: string | null
          attachments: Json | null
          content: string | null
          created_at: string
          id: string
          org_id: string
          role: string
          selection: Json | null
          seq: number
          status: string
          thread_id: string
          tool_call_id: string | null
          tool_calls: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          ai_call_id?: string | null
          attachments?: Json | null
          content?: string | null
          created_at?: string
          id?: string
          org_id: string
          role: string
          selection?: Json | null
          seq: number
          status?: string
          thread_id: string
          tool_call_id?: string | null
          tool_calls?: Json | null
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          ai_call_id?: string | null
          attachments?: Json | null
          content?: string | null
          created_at?: string
          id?: string
          org_id?: string
          role?: string
          selection?: Json | null
          seq?: number
          status?: string
          thread_id?: string
          tool_call_id?: string | null
          tool_calls?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_ai_call_id_fkey"
            columns: ["ai_call_id"]
            isOneToOne: false
            referencedRelation: "ai_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "chat_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "chat_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          brand_id: string | null
          canvas_id: string | null
          created_at: string
          created_by: string | null
          id: string
          last_message_at: string | null
          node_id: string | null
          org_id: string
          project_id: string | null
          surface: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          canvas_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_message_at?: string | null
          node_id?: string | null
          org_id: string
          project_id?: string | null
          surface?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          canvas_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_message_at?: string | null
          node_id?: string | null
          org_id?: string
          project_id?: string | null
          surface?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_threads_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "chat_threads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "chat_threads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cli_device_codes: {
        Row: {
          created_at: string
          device_hash: string
          expires_at: string
          id: string
          sealed_session: string | null
          user_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_hash: string
          expires_at: string
          id?: string
          sealed_session?: string | null
          user_code: string
        }
        Update: {
          created_at?: string
          device_hash?: string
          expires_at?: string
          id?: string
          sealed_session?: string | null
          user_code?: string
        }
        Relationships: []
      }
      cloud_chat_turns: {
        Row: {
          author_id: string | null
          chat_id: string
          created_at: string
          id: number
          mid: string
          moved_at: string | null
          org_id: string
          role: string
          sealed: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          chat_id: string
          created_at?: string
          id?: never
          mid: string
          moved_at?: string | null
          org_id: string
          role: string
          sealed: string
        }
        Update: {
          author_id?: string | null
          chat_id?: string
          created_at?: string
          id?: never
          mid?: string
          moved_at?: string | null
          org_id?: string
          role?: string
          sealed?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloud_chat_turns_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "cloud_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_chat_turns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_chat_turns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_chat_turns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_chats: {
        Row: {
          agent_name: string | null
          created_at: string
          created_by: string
          id: string
          machine_chat: string | null
          org_id: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_name?: string | null
          created_at?: string
          created_by: string
          id: string
          machine_chat?: string | null
          org_id: string
          project_id: string
          updated_at?: string
        }
        Update: {
          agent_name?: string | null
          created_at?: string
          created_by?: string
          id?: string
          machine_chat?: string | null
          org_id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloud_chats_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_chats_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_chats_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_chats_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_machine_projects: {
        Row: {
          app_dir: string | null
          base_sha: string | null
          created_at: string
          created_by: string
          failed_stage: string | null
          head_sha: string | null
          id: string
          last_activity_at: string | null
          org_id: string
          port: number
          project_id: string
          sandbox_id: string
          share_session_id: string | null
          started_at: string | null
          state: string
          stopped_at: string | null
        }
        ComputedFields: never
        Insert: {
          app_dir?: string | null
          base_sha?: string | null
          created_at?: string
          created_by: string
          failed_stage?: string | null
          head_sha?: string | null
          id?: string
          last_activity_at?: string | null
          org_id: string
          port: number
          project_id: string
          sandbox_id: string
          share_session_id?: string | null
          started_at?: string | null
          state?: string
          stopped_at?: string | null
        }
        Update: {
          app_dir?: string | null
          base_sha?: string | null
          created_at?: string
          created_by?: string
          failed_stage?: string | null
          head_sha?: string | null
          id?: string
          last_activity_at?: string | null
          org_id?: string
          port?: number
          project_id?: string
          sandbox_id?: string
          share_session_id?: string | null
          started_at?: string | null
          state?: string
          stopped_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_machine_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_machine_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_machine_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_machine_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_machine_projects_sandbox_id_fkey"
            columns: ["sandbox_id"]
            isOneToOne: false
            referencedRelation: "cloud_sandboxes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_machine_projects_share_session_id_fkey"
            columns: ["share_session_id"]
            isOneToOne: false
            referencedRelation: "share_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_project_env: {
        Row: {
          name: string
          org_id: string
          project_id: string
          secret_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          name: string
          org_id: string
          project_id: string
          secret_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          name?: string
          org_id?: string
          project_id?: string
          secret_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_project_env_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_project_env_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_project_env_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_project_env_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_projects: {
        Row: {
          created_at: string
          id: string
          name: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          org_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloud_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_room_members: {
        Row: {
          expires_at: string
          room: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          room: string
          user_id: string
        }
        Update: {
          expires_at?: string
          room?: string
          user_id?: string
        }
        Relationships: []
      }
      cloud_sandbox_flags: {
        Row: {
          created_at: string
          id: string
          reason: string
          resolved_at: string | null
          resolved_by: string | null
          subject_id: string
          subject_kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason: string
          resolved_at?: string | null
          resolved_by?: string | null
          subject_id: string
          subject_kind: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          resolved_at?: string | null
          resolved_by?: string | null
          subject_id?: string
          subject_kind?: string
        }
        Relationships: []
      }
      cloud_sandbox_reconciles: {
        Row: {
          action: string
          created_at: string
          id: string
          org_id: string | null
          project_id: string | null
          provider_name: string
          reason: string
          sandbox_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          org_id?: string | null
          project_id?: string | null
          provider_name: string
          reason: string
          sandbox_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          org_id?: string | null
          project_id?: string | null
          provider_name?: string
          reason?: string
          sandbox_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_sandbox_reconciles_sandbox_id_fkey"
            columns: ["sandbox_id"]
            isOneToOne: false
            referencedRelation: "cloud_sandboxes"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_sandbox_sessions: {
        Row: {
          active_cpu_ms: number | null
          cost_is_worst_case: boolean
          cost_micros: number
          duration_ms: number | null
          egress_bytes: number | null
          ingress_bytes: number | null
          org_id: string
          project_id: string
          provider_session_id: string
          reconciled_at: string | null
          sandbox_id: string
          started_at: string
          stop_reason: string | null
          stopped_at: string | null
        }
        ComputedFields: never
        Insert: {
          active_cpu_ms?: number | null
          cost_is_worst_case?: boolean
          cost_micros?: number
          duration_ms?: number | null
          egress_bytes?: number | null
          ingress_bytes?: number | null
          org_id: string
          project_id: string
          provider_session_id: string
          reconciled_at?: string | null
          sandbox_id: string
          started_at: string
          stop_reason?: string | null
          stopped_at?: string | null
        }
        Update: {
          active_cpu_ms?: number | null
          cost_is_worst_case?: boolean
          cost_micros?: number
          duration_ms?: number | null
          egress_bytes?: number | null
          ingress_bytes?: number | null
          org_id?: string
          project_id?: string
          provider_session_id?: string
          reconciled_at?: string | null
          sandbox_id?: string
          started_at?: string
          stop_reason?: string | null
          stopped_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_sandbox_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_sandbox_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_sandbox_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_sandbox_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_sandbox_sessions_sandbox_id_fkey"
            columns: ["sandbox_id"]
            isOneToOne: false
            referencedRelation: "cloud_sandboxes"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_sandboxes: {
        Row: {
          base_sha: string | null
          cap_stop_at: string | null
          charged_minutes: number
          created_at: string
          created_by: string
          credits_out_at: string | null
          deadline_at: string | null
          failed_stage: string | null
          host_version: string
          id: string
          last_activity_at: string | null
          last_activity_by: string | null
          lock_hash: string | null
          org_id: string
          prewarmed_at: string | null
          project_id: string
          provider: string
          provider_name: string
          provider_session_id: string | null
          region: string
          repo: string
          share_session_id: string | null
          size: string
          snapshot_bytes: number | null
          started_at: string | null
          state: string
          stopped_at: string | null
        }
        ComputedFields: never
        Insert: {
          base_sha?: string | null
          cap_stop_at?: string | null
          charged_minutes?: number
          created_at?: string
          created_by: string
          credits_out_at?: string | null
          deadline_at?: string | null
          failed_stage?: string | null
          host_version: string
          id?: string
          last_activity_at?: string | null
          last_activity_by?: string | null
          lock_hash?: string | null
          org_id: string
          prewarmed_at?: string | null
          project_id: string
          provider?: string
          provider_name: string
          provider_session_id?: string | null
          region: string
          repo: string
          share_session_id?: string | null
          size?: string
          snapshot_bytes?: number | null
          started_at?: string | null
          state?: string
          stopped_at?: string | null
        }
        Update: {
          base_sha?: string | null
          cap_stop_at?: string | null
          charged_minutes?: number
          created_at?: string
          created_by?: string
          credits_out_at?: string | null
          deadline_at?: string | null
          failed_stage?: string | null
          host_version?: string
          id?: string
          last_activity_at?: string | null
          last_activity_by?: string | null
          lock_hash?: string | null
          org_id?: string
          prewarmed_at?: string | null
          project_id?: string
          provider?: string
          provider_name?: string
          provider_session_id?: string | null
          region?: string
          repo?: string
          share_session_id?: string | null
          size?: string
          snapshot_bytes?: number | null
          started_at?: string | null
          state?: string
          stopped_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_sandboxes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_sandboxes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_sandboxes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_sandboxes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_sandboxes_share_session_id_fkey"
            columns: ["share_session_id"]
            isOneToOne: false
            referencedRelation: "share_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_saved_work: {
        Row: {
          alerted_at: string | null
          archive_downloaded_at: string | null
          archive_expires_at: string | null
          archive_mailed_at: string | null
          archive_path: string | null
          archive_warned_at: string | null
          autosave_ref: string
          base_sha: string
          held: NonNullable<Json>
          last_error: string | null
          last_sha: string | null
          org_id: string
          project_id: string
          pull_url: string | null
          saved_at: string | null
          state: NonNullable<Json>
          updated_at: string
          visible_branch: string | null
          visible_sha: string | null
        }
        ComputedFields: never
        Insert: {
          alerted_at?: string | null
          archive_downloaded_at?: string | null
          archive_expires_at?: string | null
          archive_mailed_at?: string | null
          archive_path?: string | null
          archive_warned_at?: string | null
          autosave_ref: string
          base_sha: string
          held?: NonNullable<Json>
          last_error?: string | null
          last_sha?: string | null
          org_id: string
          project_id: string
          pull_url?: string | null
          saved_at?: string | null
          state?: NonNullable<Json>
          updated_at?: string
          visible_branch?: string | null
          visible_sha?: string | null
        }
        Update: {
          alerted_at?: string | null
          archive_downloaded_at?: string | null
          archive_expires_at?: string | null
          archive_mailed_at?: string | null
          archive_path?: string | null
          archive_warned_at?: string | null
          autosave_ref?: string
          base_sha?: string
          held?: NonNullable<Json>
          last_error?: string | null
          last_sha?: string | null
          org_id?: string
          project_id?: string
          pull_url?: string | null
          saved_at?: string | null
          state?: NonNullable<Json>
          updated_at?: string
          visible_branch?: string | null
          visible_sha?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_saved_work_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_saved_work_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_saved_work_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloud_saved_work_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_spare_machines: {
        Row: {
          created_at: string
          name: string
          region: string
          template: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          region: string
          template: string
        }
        Update: {
          created_at?: string
          name?: string
          region?: string
          template?: string
        }
        Relationships: []
      }
      cloud_tarball_tickets: {
        Row: {
          created_at: string
          expires_at: string
          hash: string
          org_id: string
          repo: string
          sha: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          hash: string
          org_id: string
          repo: string
          sha: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          hash?: string
          org_id?: string
          repo?: string
          sha?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloud_tarball_tickets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_tarball_tickets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "cloud_tarball_tickets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      competitor_ads: {
        Row: {
          brand_id: string | null
          country: string
          created_at: string
          creative_body: string | null
          creative_title: string | null
          cta: string | null
          external_ad_id: string
          fetched_at: string
          first_seen_at: string | null
          found_via: string | null
          id: string
          is_active: boolean | null
          landing_url: string | null
          last_seen_at: string | null
          matched_terms: string | null
          media: Json | null
          node_id: string | null
          org_id: string
          page_id: string | null
          page_name: string | null
          platform: string
          raw: Json | null
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          country: string
          created_at?: string
          creative_body?: string | null
          creative_title?: string | null
          cta?: string | null
          external_ad_id: string
          fetched_at?: string
          first_seen_at?: string | null
          found_via?: string | null
          id?: string
          is_active?: boolean | null
          landing_url?: string | null
          last_seen_at?: string | null
          matched_terms?: string | null
          media?: Json | null
          node_id?: string | null
          org_id: string
          page_id?: string | null
          page_name?: string | null
          platform?: string
          raw?: Json | null
        }
        Update: {
          brand_id?: string | null
          country?: string
          created_at?: string
          creative_body?: string | null
          creative_title?: string | null
          cta?: string | null
          external_ad_id?: string
          fetched_at?: string
          first_seen_at?: string | null
          found_via?: string | null
          id?: string
          is_active?: boolean | null
          landing_url?: string | null
          last_seen_at?: string | null
          matched_terms?: string | null
          media?: Json | null
          node_id?: string | null
          org_id?: string
          page_id?: string | null
          page_name?: string | null
          platform?: string
          raw?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "competitor_ads_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitor_ads_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitor_ads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "competitor_ads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "competitor_ads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          affected_user_id: string | null
          automated: boolean
          canvas_id: string | null
          counter_notice: Json | null
          counter_noticed_at: string | null
          counter_token_hash: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string | null
          decision_note: string | null
          details: NonNullable<Json>
          escalated_at: string | null
          ground: string | null
          id: string
          node_id: string | null
          org_id: string | null
          priority: number
          reason: string
          removed_share_token: string | null
          reporter_email: string | null
          reporter_fingerprint: string
          reporter_name: string | null
          reporter_user_id: string | null
          restore_after: string | null
          share_token: string | null
          status: string
          suit_filed_at: string | null
          target_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          affected_user_id?: string | null
          automated?: boolean
          canvas_id?: string | null
          counter_notice?: Json | null
          counter_noticed_at?: string | null
          counter_token_hash?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          decision_note?: string | null
          details?: NonNullable<Json>
          escalated_at?: string | null
          ground?: string | null
          id?: string
          node_id?: string | null
          org_id?: string | null
          priority: number
          reason: string
          removed_share_token?: string | null
          reporter_email?: string | null
          reporter_fingerprint: string
          reporter_name?: string | null
          reporter_user_id?: string | null
          restore_after?: string | null
          share_token?: string | null
          status?: string
          suit_filed_at?: string | null
          target_url: string
          updated_at?: string
        }
        Update: {
          affected_user_id?: string | null
          automated?: boolean
          canvas_id?: string | null
          counter_notice?: Json | null
          counter_noticed_at?: string | null
          counter_token_hash?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          decision_note?: string | null
          details?: NonNullable<Json>
          escalated_at?: string | null
          ground?: string | null
          id?: string
          node_id?: string | null
          org_id?: string | null
          priority?: number
          reason?: string
          removed_share_token?: string | null
          reporter_email?: string | null
          reporter_fingerprint?: string
          reporter_name?: string | null
          reporter_user_id?: string | null
          restore_after?: string | null
          share_token?: string | null
          status?: string
          suit_filed_at?: string | null
          target_url?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "content_reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "content_reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_ledger: {
        Row: {
          ai_call_id: string | null
          amount: number
          billing_scope: string
          call_key: string | null
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          kind: string
          month_expires_at: string | null
          month_part: number
          note: string | null
          org_id: string
          period_key: string | null
          request_id: string | null
          social_account_id: string | null
          source: string
          store_event_id: string | null
          stripe_checkout_id: string | null
          stripe_event_id: string | null
          stripe_invoice_id: string | null
          trial_expires_at: string | null
          trial_part: number
        }
        ComputedFields: never
        Insert: {
          ai_call_id?: string | null
          amount: number
          billing_scope?: string
          call_key?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind: string
          month_expires_at?: string | null
          month_part?: number
          note?: string | null
          org_id: string
          period_key?: string | null
          request_id?: string | null
          social_account_id?: string | null
          source: string
          store_event_id?: string | null
          stripe_checkout_id?: string | null
          stripe_event_id?: string | null
          stripe_invoice_id?: string | null
          trial_expires_at?: string | null
          trial_part?: number
        }
        Update: {
          ai_call_id?: string | null
          amount?: number
          billing_scope?: string
          call_key?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          month_expires_at?: string | null
          month_part?: number
          note?: string | null
          org_id?: string
          period_key?: string | null
          request_id?: string | null
          social_account_id?: string | null
          source?: string
          store_event_id?: string | null
          stripe_checkout_id?: string | null
          stripe_event_id?: string | null
          stripe_invoice_id?: string | null
          trial_expires_at?: string | null
          trial_part?: number
        }
        Relationships: [
          {
            foreignKeyName: "credit_ledger_ai_call_id_fkey"
            columns: ["ai_call_id"]
            isOneToOne: false
            referencedRelation: "ai_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_billing_scope_fkey"
            columns: ["billing_scope"]
            isOneToOne: false
            referencedRelation: "billing_scopes"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "credit_ledger_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "credit_ledger_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "credit_ledger_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_contacts: {
        Row: {
          channel: string | null
          company: string | null
          contact_form_url: string | null
          country: string | null
          created_at: string
          deal_value_eur: number | null
          email: string | null
          fit_reason: string | null
          hook: string | null
          hook_at: string | null
          hook_source: string | null
          id: string
          kind: string
          last_contacted_at: string | null
          lost_reason: string | null
          name: string
          next_action: string | null
          next_action_at: string | null
          notes: string
          org_id: string
          profile_url: string | null
          role: string | null
          score: number | null
          source_url: string | null
          stack: string | null
          stage: string
          tags: string[]
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string | null
          company?: string | null
          contact_form_url?: string | null
          country?: string | null
          created_at?: string
          deal_value_eur?: number | null
          email?: string | null
          fit_reason?: string | null
          hook?: string | null
          hook_at?: string | null
          hook_source?: string | null
          id?: string
          kind?: string
          last_contacted_at?: string | null
          lost_reason?: string | null
          name: string
          next_action?: string | null
          next_action_at?: string | null
          notes?: string
          org_id: string
          profile_url?: string | null
          role?: string | null
          score?: number | null
          source_url?: string | null
          stack?: string | null
          stage?: string
          tags?: string[]
          updated_at?: string
          website?: string | null
        }
        Update: {
          channel?: string | null
          company?: string | null
          contact_form_url?: string | null
          country?: string | null
          created_at?: string
          deal_value_eur?: number | null
          email?: string | null
          fit_reason?: string | null
          hook?: string | null
          hook_at?: string | null
          hook_source?: string | null
          id?: string
          kind?: string
          last_contacted_at?: string | null
          lost_reason?: string | null
          name?: string
          next_action?: string | null
          next_action_at?: string | null
          notes?: string
          org_id?: string
          profile_url?: string | null
          role?: string | null
          score?: number | null
          source_url?: string | null
          stack?: string | null
          stage?: string
          tags?: string[]
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_email_templates: {
        Row: {
          audience: string
          body: string
          created_at: string
          id: string
          name: string
          org_id: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          body: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          subject: string
          updated_at?: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_email_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_email_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_email_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_events: {
        Row: {
          at: string
          body: string
          channel: string | null
          contact_id: string
          id: string
          kind: string
          org_id: string
          template_id: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          body?: string
          channel?: string | null
          contact_id: string
          id?: string
          kind: string
          org_id: string
          template_id?: string | null
        }
        Update: {
          at?: string
          body?: string
          channel?: string | null
          contact_id?: string
          id?: string
          kind?: string
          org_id?: string
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_events_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "crm_email_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_influencer_events: {
        Row: {
          at: string
          body: string
          id: string
          influencer_id: string
          kind: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          body?: string
          id?: string
          influencer_id: string
          kind: string
          org_id: string
        }
        Update: {
          at?: string
          body?: string
          id?: string
          influencer_id?: string
          kind?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_influencer_events_influencer_id_fkey"
            columns: ["influencer_id"]
            isOneToOne: false
            referencedRelation: "crm_influencers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_influencer_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_influencer_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_influencer_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_influencers: {
        Row: {
          audience: string | null
          avg_comments: number | null
          avg_views: number | null
          contact_email: string | null
          contact_url: string | null
          cost_eur: number | null
          cost_note: string | null
          cost_source_url: string | null
          cost_status: string
          country: string | null
          created_at: string
          engagement_rate: number | null
          fit_score: number | null
          handle: string | null
          id: string
          last_contacted_at: string | null
          metrics_note: string | null
          metrics_source_url: string | null
          name: string
          notes: string
          org_id: string
          platform: string
          reach: number | null
          stage: string
          topic: string | null
          updated_at: string
          url: string | null
          why: string
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          avg_comments?: number | null
          avg_views?: number | null
          contact_email?: string | null
          contact_url?: string | null
          cost_eur?: number | null
          cost_note?: string | null
          cost_source_url?: string | null
          cost_status?: string
          country?: string | null
          created_at?: string
          engagement_rate?: number | null
          fit_score?: number | null
          handle?: string | null
          id?: string
          last_contacted_at?: string | null
          metrics_note?: string | null
          metrics_source_url?: string | null
          name: string
          notes?: string
          org_id: string
          platform: string
          reach?: number | null
          stage?: string
          topic?: string | null
          updated_at?: string
          url?: string | null
          why?: string
        }
        Update: {
          audience?: string | null
          avg_comments?: number | null
          avg_views?: number | null
          contact_email?: string | null
          contact_url?: string | null
          cost_eur?: number | null
          cost_note?: string | null
          cost_source_url?: string | null
          cost_status?: string
          country?: string | null
          created_at?: string
          engagement_rate?: number | null
          fit_score?: number | null
          handle?: string | null
          id?: string
          last_contacted_at?: string | null
          metrics_note?: string | null
          metrics_source_url?: string | null
          name?: string
          notes?: string
          org_id?: string
          platform?: string
          reach?: number | null
          stage?: string
          topic?: string | null
          updated_at?: string
          url?: string | null
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_influencers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_influencers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crm_influencers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_voices: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          consent_attested_at: string | null
          consent_basis: string | null
          consent_speaker: string | null
          created_at: string
          description: string | null
          id: string
          method: string
          name: string
          org_id: string
          preview_url: string | null
          provider_voice_id: string
          samples_purged_at: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          consent_attested_at?: string | null
          consent_basis?: string | null
          consent_speaker?: string | null
          created_at?: string
          description?: string | null
          id?: string
          method: string
          name: string
          org_id: string
          preview_url?: string | null
          provider_voice_id: string
          samples_purged_at?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          consent_attested_at?: string | null
          consent_basis?: string | null
          consent_speaker?: string | null
          created_at?: string
          description?: string | null
          id?: string
          method?: string
          name?: string
          org_id?: string
          preview_url?: string | null
          provider_voice_id?: string
          samples_purged_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "custom_voices_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_voices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "custom_voices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "custom_voices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      effects: {
        Row: {
          actor_id: string
          actor_kind: string
          agent_key: string | null
          check_problems: NonNullable<Json>
          check_state: string
          cost_ms: number | null
          created_at: string
          deleted_at: string | null
          frag: string
          id: string
          name: string
          org_id: string
          params: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_kind: string
          agent_key?: string | null
          check_problems?: NonNullable<Json>
          check_state?: string
          cost_ms?: number | null
          created_at?: string
          deleted_at?: string | null
          frag: string
          id?: string
          name: string
          org_id: string
          params?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          actor_kind?: string
          agent_key?: string | null
          check_problems?: NonNullable<Json>
          check_state?: string
          cost_ms?: number | null
          created_at?: string
          deleted_at?: string | null
          frag?: string
          id?: string
          name?: string
          org_id?: string
          params?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "effects_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "effects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "effects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "effects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      element_node_migration: {
        Row: {
          emptied: boolean
          legacy_data: NonNullable<Json>
          migrated_at: string
          node_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          emptied: boolean
          legacy_data: NonNullable<Json>
          migrated_at?: string
          node_id: string
          org_id: string
        }
        Update: {
          emptied?: boolean
          legacy_data?: NonNullable<Json>
          migrated_at?: string
          node_id?: string
          org_id?: string
        }
        Relationships: []
      }
      feature_flags: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      frame_code_links: {
        Row: {
          app_root: string
          base_branch: string
          base_sha: string
          before_poster: string | null
          created_at: string
          created_by: string | null
          entry: string
          entry_key: string
          entry_kind: string
          files: string[]
          kept_sha: string | null
          node_id: string
          org_id: string
          project_id: string
          pull_number: number | null
          push_branch: string | null
          push_parent: string | null
          push_sha: string | null
          push_touched: string[] | null
          repo: string
          restored: Json | null
          role: string | null
          route: string | null
          route_params: NonNullable<Json>
          source: string
          updated_at: string
          variant_of: string | null
          work_branch: string | null
          writable: boolean
        }
        ComputedFields: never
        Insert: {
          app_root?: string
          base_branch: string
          base_sha: string
          before_poster?: string | null
          created_at?: string
          created_by?: string | null
          entry: string
          entry_key: string
          entry_kind: string
          files?: string[]
          kept_sha?: string | null
          node_id: string
          org_id: string
          project_id: string
          pull_number?: number | null
          push_branch?: string | null
          push_parent?: string | null
          push_sha?: string | null
          push_touched?: string[] | null
          repo: string
          restored?: Json | null
          role?: string | null
          route?: string | null
          route_params?: NonNullable<Json>
          source?: string
          updated_at?: string
          variant_of?: string | null
          work_branch?: string | null
          writable?: boolean
        }
        Update: {
          app_root?: string
          base_branch?: string
          base_sha?: string
          before_poster?: string | null
          created_at?: string
          created_by?: string | null
          entry?: string
          entry_key?: string
          entry_kind?: string
          files?: string[]
          kept_sha?: string | null
          node_id?: string
          org_id?: string
          project_id?: string
          pull_number?: number | null
          push_branch?: string | null
          push_parent?: string | null
          push_sha?: string | null
          push_touched?: string[] | null
          repo?: string
          restored?: Json | null
          role?: string | null
          route?: string | null
          route_params?: NonNullable<Json>
          source?: string
          updated_at?: string
          variant_of?: string | null
          work_branch?: string | null
          writable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "frame_code_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "frame_code_links_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "frame_code_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "frame_code_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "frame_code_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "frame_code_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "frame_code_links_variant_of_fkey"
            columns: ["variant_of"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_items: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          assets: NonNullable<Json>
          author_name: string
          created_at: string
          description: string
          doc: NonNullable<Json>
          duration_s: number
          format: string
          id: string
          kind: string
          org_id: string
          poster_url: string | null
          preview_url: string | null
          published_at: string | null
          remix_count: number
          remixed_from: string | null
          source_node_id: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind: string
          agent_key?: string | null
          assets?: NonNullable<Json>
          author_name: string
          created_at?: string
          description?: string
          doc: NonNullable<Json>
          duration_s: number
          format: string
          id?: string
          kind: string
          org_id: string
          poster_url?: string | null
          preview_url?: string | null
          published_at?: string | null
          remix_count?: number
          remixed_from?: string | null
          source_node_id?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          assets?: NonNullable<Json>
          author_name?: string
          created_at?: string
          description?: string
          doc?: NonNullable<Json>
          duration_s?: number
          format?: string
          id?: string
          kind?: string
          org_id?: string
          poster_url?: string | null
          preview_url?: string | null
          published_at?: string | null
          remix_count?: number
          remixed_from?: string | null
          source_node_id?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gallery_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "gallery_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "gallery_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_items_remixed_from_fkey"
            columns: ["remixed_from"]
            isOneToOne: false
            referencedRelation: "gallery_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_items_source_node_id_fkey"
            columns: ["source_node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_remixes: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          created_at: string
          id: string
          item_id: string | null
          node_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind: string
          agent_key?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          node_id: string
          org_id: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          node_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_remixes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "gallery_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_remixes_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: true
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_remixes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "gallery_remixes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "gallery_remixes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      git_push_locks: {
        Row: {
          expires_at: string
          holder: string
          lock_key: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          holder: string
          lock_key: string
          org_id: string
        }
        Update: {
          expires_at?: string
          holder?: string
          lock_key?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "git_push_locks_holder_fkey"
            columns: ["holder"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "git_push_locks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "git_push_locks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "git_push_locks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      github_connections: {
        Row: {
          avatar_url: string | null
          connected_at: string
          github_user_id: number
          installation_ids: number[]
          login: string
          sealed_grant: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          connected_at?: string
          github_user_id: number
          installation_ids?: number[]
          login: string
          sealed_grant: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          connected_at?: string
          github_user_id?: number
          installation_ids?: number[]
          login?: string
          sealed_grant?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      host_members: {
        Row: {
          host_id: string
          joined_at: string
          org_id: string
          removed_at: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          host_id: string
          joined_at?: string
          org_id: string
          removed_at?: string | null
          role: string
          user_id: string
        }
        Update: {
          host_id?: string
          joined_at?: string
          org_id?: string
          removed_at?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "host_members_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "host_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "host_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "host_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      host_projects: {
        Row: {
          host_id: string
          org_id: string
          projects: Json
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          host_id: string
          org_id: string
          projects?: Json
          updated_at?: string
        }
        Update: {
          host_id?: string
          org_id?: string
          projects?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "host_projects_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: true
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "host_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "host_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "host_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      hosts: {
        Row: {
          created_at: string
          id: string
          kind: string
          last_seen_at: string | null
          name: string
          org_id: string
          owner_user_id: string
          paired_at: string | null
          pairing_code: string | null
          platform: string | null
          project_id: string | null
          public_key: string | null
          remote_enabled: boolean
          revoked_at: string | null
          shared: boolean
          version: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          kind?: string
          last_seen_at?: string | null
          name: string
          org_id: string
          owner_user_id: string
          paired_at?: string | null
          pairing_code?: string | null
          platform?: string | null
          project_id?: string | null
          public_key?: string | null
          remote_enabled?: boolean
          revoked_at?: string | null
          shared?: boolean
          version?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          last_seen_at?: string | null
          name?: string
          org_id?: string
          owner_user_id?: string
          paired_at?: string | null
          pairing_code?: string | null
          platform?: string | null
          project_id?: string | null
          public_key?: string | null
          remote_enabled?: boolean
          revoked_at?: string | null
          shared?: boolean
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hosts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "hosts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "hosts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hosts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      influencer_views: {
        Row: {
          created_at: string
          height: number | null
          id: string
          influencer_id: string
          label: string
          mime_type: string | null
          org_id: string | null
          sort_order: number
          storage_path: string
          view_key: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          influencer_id: string
          label: string
          mime_type?: string | null
          org_id?: string | null
          sort_order?: number
          storage_path: string
          view_key: string
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          influencer_id?: string
          label?: string
          mime_type?: string | null
          org_id?: string | null
          sort_order?: number
          storage_path?: string
          view_key?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "influencer_views_influencer_id_fkey"
            columns: ["influencer_id"]
            isOneToOne: false
            referencedRelation: "influencers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "influencer_views_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "influencer_views_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "influencer_views_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      influencers: {
        Row: {
          actor_id: string | null
          actor_kind: string
          adult_persona_at: string | null
          age: number | null
          body_type: string | null
          builder: Json | null
          consent: boolean
          created_at: string
          deleted_at: string | null
          ethnicity: string | null
          gender: string | null
          height_band: string | null
          id: string
          name: string
          org_id: string | null
          slug: string
          source: string
          summary: string | null
          template_of: string | null
          traits: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          adult_persona_at?: string | null
          age?: number | null
          body_type?: string | null
          builder?: Json | null
          consent?: boolean
          created_at?: string
          deleted_at?: string | null
          ethnicity?: string | null
          gender?: string | null
          height_band?: string | null
          id?: string
          name: string
          org_id?: string | null
          slug: string
          source?: string
          summary?: string | null
          template_of?: string | null
          traits?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          adult_persona_at?: string | null
          age?: number | null
          body_type?: string | null
          builder?: Json | null
          consent?: boolean
          created_at?: string
          deleted_at?: string | null
          ethnicity?: string | null
          gender?: string | null
          height_band?: string | null
          id?: string
          name?: string
          org_id?: string | null
          slug?: string
          source?: string
          summary?: string | null
          template_of?: string | null
          traits?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "influencers_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "influencers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "influencers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "influencers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "influencers_template_of_fkey"
            columns: ["template_of"]
            isOneToOne: false
            referencedRelation: "influencers"
            referencedColumns: ["id"]
          },
        ]
      }
      layouts: {
        Row: {
          actor_id: string
          actor_kind: string
          agent_key: string | null
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          name: string
          org_id: string
          spec: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_kind: string
          agent_key?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          name: string
          org_id: string
          spec: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          actor_kind?: string
          agent_key?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          name?: string
          org_id?: string
          spec?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "layouts_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "layouts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "layouts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "layouts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_oauth_clients: {
        Row: {
          created_at: string
          id: string
          name: string
          redirect_uris: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name: string
          redirect_uris: string[]
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          redirect_uris?: string[]
        }
        Relationships: []
      }
      mcp_oauth_codes: {
        Row: {
          challenge: string
          client_id: string
          expires_at: string
          hash: string
          redirect_uri: string
          resource: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge: string
          client_id: string
          expires_at: string
          hash: string
          redirect_uri: string
          resource: string
          user_id: string
        }
        Update: {
          challenge?: string
          client_id?: string
          expires_at?: string
          hash?: string
          redirect_uri?: string
          resource?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_oauth_codes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "mcp_oauth_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_oauth_grants: {
        Row: {
          access_expires_at: string
          access_hash: string
          client_id: string
          created_at: string
          refresh_expires_at: string
          refresh_hash: string
          resource: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at: string
          access_hash: string
          client_id: string
          created_at?: string
          refresh_expires_at: string
          refresh_hash: string
          resource: string
          user_id: string
        }
        Update: {
          access_expires_at?: string
          access_hash?: string
          client_id?: string
          created_at?: string
          refresh_expires_at?: string
          refresh_hash?: string
          resource?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_oauth_grants_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "mcp_oauth_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      mobile_devices: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          org_id: string
          platform: string
          settings: NonNullable<Json>
          token: string
          user_id: string
          viewing_chat: string | null
          viewing_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          org_id: string
          platform: string
          settings?: NonNullable<Json>
          token: string
          user_id: string
          viewing_chat?: string | null
          viewing_until?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          org_id?: string
          platform?: string
          settings?: NonNullable<Json>
          token?: string
          user_id?: string
          viewing_chat?: string | null
          viewing_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mobile_devices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "mobile_devices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "mobile_devices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      mobile_push_sends: {
        Row: {
          checked_at: string | null
          device_id: string | null
          id: string
          kind: string
          org_id: string
          sent_at: string
          ticket_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          device_id?: string | null
          id?: string
          kind: string
          org_id: string
          sent_at?: string
          ticket_id?: string | null
          user_id: string
        }
        Update: {
          checked_at?: string | null
          device_id?: string | null
          id?: string
          kind?: string
          org_id?: string
          sent_at?: string
          ticket_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mobile_push_sends_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "mobile_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobile_push_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "mobile_push_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "mobile_push_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      mobile_session_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          org_id: string
          target: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          org_id: string
          target: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          org_id?: string
          target?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mobile_session_codes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "mobile_session_codes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "mobile_session_codes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_checks: {
        Row: {
          actor_id: string | null
          actor_kind: string
          category: string | null
          created_at: string
          id: string
          model: string | null
          node_id: string | null
          org_id: string
          probabilities: NonNullable<Json>
          reason: string | null
          stage: string
          uncensored: boolean
          verdict: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          category?: string | null
          created_at?: string
          id?: string
          model?: string | null
          node_id?: string | null
          org_id: string
          probabilities?: NonNullable<Json>
          reason?: string | null
          stage: string
          uncensored?: boolean
          verdict: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          category?: string | null
          created_at?: string
          id?: string
          model?: string | null
          node_id?: string | null
          org_id?: string
          probabilities?: NonNullable<Json>
          reason?: string | null
          stage?: string
          uncensored?: boolean
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "moderation_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "moderation_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      motion_revisions: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          created_at: string
          doc: NonNullable<Json>
          id: string
          layers_touched: number | null
          node_id: string
          org_id: string
          sealed: boolean
          session_id: string | null
          summary: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind: string
          agent_key?: string | null
          created_at?: string
          doc: NonNullable<Json>
          id?: string
          layers_touched?: number | null
          node_id: string
          org_id: string
          sealed?: boolean
          session_id?: string | null
          summary?: string | null
          version: number
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          created_at?: string
          doc?: NonNullable<Json>
          id?: string
          layers_touched?: number | null
          node_id?: string
          org_id?: string
          sealed?: boolean
          session_id?: string | null
          summary?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "motion_revisions_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "motion_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "motion_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "motion_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      motion_templates: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          created_at: string
          description: string
          doc: NonNullable<Json>
          id: string
          name: string
          org_id: string
          poster_frame: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind: string
          agent_key?: string | null
          created_at?: string
          description?: string
          doc: NonNullable<Json>
          id?: string
          name: string
          org_id: string
          poster_frame?: number
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          created_at?: string
          description?: string
          doc?: NonNullable<Json>
          id?: string
          name?: string
          org_id?: string
          poster_frame?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "motion_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "motion_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "motion_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      node_runs: {
        Row: {
          actor_id: string | null
          actor_kind: string
          attempts: number
          claimed_at: string | null
          cost_usd: number | null
          created_at: string
          error: string | null
          external_job_id: string | null
          finished_at: string | null
          id: string
          model: string | null
          node_id: string
          org_id: string
          output_asset_id: string | null
          params: Json | null
          prompt: string | null
          provider_purged_at: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          attempts?: number
          claimed_at?: string | null
          cost_usd?: number | null
          created_at?: string
          error?: string | null
          external_job_id?: string | null
          finished_at?: string | null
          id?: string
          model?: string | null
          node_id: string
          org_id: string
          output_asset_id?: string | null
          params?: Json | null
          prompt?: string | null
          provider_purged_at?: string | null
          started_at?: string
          status?: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          attempts?: number
          claimed_at?: string | null
          cost_usd?: number | null
          created_at?: string
          error?: string | null
          external_job_id?: string | null
          finished_at?: string | null
          id?: string
          model?: string | null
          node_id?: string
          org_id?: string
          output_asset_id?: string | null
          params?: Json | null
          prompt?: string | null
          provider_purged_at?: string | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "node_runs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "node_runs_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "node_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "node_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "node_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "node_runs_output_asset_id_fkey"
            columns: ["output_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      nodes: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          canvas_id: string
          created_at: string
          data: NonNullable<Json>
          deleted_at: string | null
          display_name: string | null
          height: number | null
          id: string
          lock_actor_id: string | null
          lock_actor_kind: string | null
          lock_agent_key: string | null
          lock_at: string | null
          org_id: string
          project_id: string
          public_expires_at: string | null
          public_token_hash: string | null
          type: string
          updated_at: string
          version: number
          width: number | null
          x: number
          y: number
          z: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          canvas_id: string
          created_at?: string
          data?: NonNullable<Json>
          deleted_at?: string | null
          display_name?: string | null
          height?: number | null
          id?: string
          lock_actor_id?: string | null
          lock_actor_kind?: string | null
          lock_agent_key?: string | null
          lock_at?: string | null
          org_id: string
          project_id: string
          public_expires_at?: string | null
          public_token_hash?: string | null
          type: string
          updated_at?: string
          version?: number
          width?: number | null
          x: number
          y: number
          z?: number
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          canvas_id?: string
          created_at?: string
          data?: NonNullable<Json>
          deleted_at?: string | null
          display_name?: string | null
          height?: number | null
          id?: string
          lock_actor_id?: string | null
          lock_actor_kind?: string | null
          lock_agent_key?: string | null
          lock_at?: string | null
          org_id?: string
          project_id?: string
          public_expires_at?: string | null
          public_token_hash?: string | null
          type?: string
          updated_at?: string
          version?: number
          width?: number | null
          x?: number
          y?: number
          z?: number
        }
        Relationships: [
          {
            foreignKeyName: "nodes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_lock_actor_id_fkey"
            columns: ["lock_actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "nodes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "nodes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      nodes_connections: {
        Row: {
          actor_id: string | null
          actor_kind: string
          canvas_id: string
          created_at: string
          deleted_at: string | null
          id: string
          mode: string
          org_id: string
          source_handle: string | null
          source_node_id: string
          target_handle: string | null
          target_node_id: string
          tie: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          canvas_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          mode?: string
          org_id: string
          source_handle?: string | null
          source_node_id: string
          target_handle?: string | null
          target_node_id: string
          tie?: Json | null
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          canvas_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          mode?: string
          org_id?: string
          source_handle?: string | null
          source_node_id?: string
          target_handle?: string | null
          target_node_id?: string
          tie?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "nodes_connections_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_connections_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "nodes_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "nodes_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_connections_source_node_id_fkey"
            columns: ["source_node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nodes_connections_target_node_id_fkey"
            columns: ["target_node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      org_access_requests: {
        Row: {
          created_at: string
          id: string
          kind: string
          org_id: string
          origin: string
          repo: string
          requested_by: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          org_id: string
          origin: string
          repo: string
          requested_by: string
          resolved_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          origin?: string
          repo?: string
          requested_by?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_access_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_access_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_access_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_fonts: {
        Row: {
          created_at: string
          family: string
          id: string
          org_id: string
          path: string
          style: string
          uploaded_by: string | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          family: string
          id: string
          org_id: string
          path: string
          style?: string
          uploaded_by?: string | null
          weight?: number
        }
        Update: {
          created_at?: string
          family?: string
          id?: string
          org_id?: string
          path?: string
          style?: string
          uploaded_by?: string | null
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "org_fonts_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_fonts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_fonts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_fonts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_fonts_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      org_github_connections: {
        Row: {
          avatar_url: string | null
          connected_at: string
          connected_by: string | null
          github_user_id: number
          installation_ids: number[]
          login: string
          org_id: string
          other_holders: string[]
          sealed_grant: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          connected_at?: string
          connected_by?: string | null
          github_user_id: number
          installation_ids?: number[]
          login: string
          org_id: string
          other_holders?: string[]
          sealed_grant: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          connected_at?: string
          connected_by?: string | null
          github_user_id?: number
          installation_ids?: number[]
          login?: string
          org_id?: string
          other_holders?: string[]
          sealed_grant?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_github_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_github_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_github_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_model_allowlist: {
        Row: {
          created_at: string
          medium: string
          model_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          medium: string
          model_id: string
          org_id: string
        }
        Update: {
          created_at?: string
          medium?: string
          model_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_model_allowlist_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_model_allowlist_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_model_allowlist_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_sites: {
        Row: {
          branch: string
          created_by: string | null
          org_id: string
          origin: string
          publish_policy: string
          repo: string
          root: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch: string
          created_by?: string | null
          org_id: string
          origin: string
          publish_policy?: string
          repo: string
          root?: string
          updated_at?: string
        }
        Update: {
          branch?: string
          created_by?: string | null
          org_id?: string
          origin?: string
          publish_policy?: string
          repo?: string
          root?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_sites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_sites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_sites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_spend_caps: {
        Row: {
          cap_usd: number
          created_at: string
          id: string
          org_id: string
          project_id: string | null
          reset: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          cap_usd: number
          created_at?: string
          id?: string
          org_id: string
          project_id?: string | null
          reset?: string
          scope: string
        }
        Update: {
          cap_usd?: number
          created_at?: string
          id?: string
          org_id?: string
          project_id?: string | null
          reset?: string
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_spend_caps_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_spend_caps_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_spend_caps_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_spend_caps_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      org_uncensored_optins: {
        Row: {
          attested_adult: boolean
          disabled_at: string | null
          disabled_by: string | null
          enabled_at: string
          enabled_by: string
          org_id: string
          policy_version: string
        }
        ComputedFields: never
        Insert: {
          attested_adult: boolean
          disabled_at?: string | null
          disabled_by?: string | null
          enabled_at?: string
          enabled_by: string
          org_id: string
          policy_version: string
        }
        Update: {
          attested_adult?: boolean
          disabled_at?: string | null
          disabled_by?: string | null
          enabled_at?: string
          enabled_by?: string
          org_id?: string
          policy_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_uncensored_optins_disabled_by_fkey"
            columns: ["disabled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_uncensored_optins_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_uncensored_optins_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_uncensored_optins_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_uncensored_optins_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      orgs: {
        Row: {
          created_at: string
          editor_seats_grandfathered_at: string | null
          id: string
          name: string
          seats_checked_at: string | null
          seats_paid: number | null
          seats_paid_until: string | null
          seats_sync_until: string | null
          slug: string
          store_plan_expires_at: string | null
          store_plan_product: string | null
          store_plan_store: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          editor_seats_grandfathered_at?: string | null
          id?: string
          name: string
          seats_checked_at?: string | null
          seats_paid?: number | null
          seats_paid_until?: string | null
          seats_sync_until?: string | null
          slug: string
          store_plan_expires_at?: string | null
          store_plan_product?: string | null
          store_plan_store?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          editor_seats_grandfathered_at?: string | null
          id?: string
          name?: string
          seats_checked_at?: string | null
          seats_paid?: number | null
          seats_paid_until?: string | null
          seats_sync_until?: string | null
          slug?: string
          store_plan_expires_at?: string | null
          store_plan_product?: string | null
          store_plan_store?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      orgs_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          org_id: string
          role: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by?: string | null
          org_id: string
          role: string
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id?: string
          role?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "orgs_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orgs_invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "orgs_invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "orgs_invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      orgs_members: {
        Row: {
          created_at: string
          id: string
          org_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orgs_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "orgs_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "orgs_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orgs_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      page_shares: {
        Row: {
          created_at: string
          html: string
          id: string
          org_id: string
          owner_user_id: string
          revoked_at: string | null
          title: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          html: string
          id?: string
          org_id: string
          owner_user_id: string
          revoked_at?: string | null
          title: string
          token_hash: string
        }
        Update: {
          created_at?: string
          html?: string
          id?: string
          org_id?: string
          owner_user_id?: string
          revoked_at?: string | null
          title?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_shares_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "page_shares_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "page_shares_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      post_sources: {
        Row: {
          created_at: string
          node_id: string
          post_id: string
          role: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          node_id: string
          post_id: string
          role?: string | null
        }
        Update: {
          created_at?: string
          node_id?: string
          post_id?: string
          role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_sources_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_sources_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          actor_id: string | null
          actor_kind: string
          agent_key: string | null
          brand_id: string
          caption: string
          created_at: string
          id: string
          link_url: string | null
          media: NonNullable<Json>
          org_id: string
          per_platform: Json | null
          planned_for: string | null
          status: string
          title: string | null
          updated_at: string
          zernio_post_ids: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          brand_id: string
          caption?: string
          created_at?: string
          id?: string
          link_url?: string | null
          media?: NonNullable<Json>
          org_id: string
          per_platform?: Json | null
          planned_for?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          zernio_post_ids?: NonNullable<Json>
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          agent_key?: string | null
          brand_id?: string
          caption?: string
          created_at?: string
          id?: string
          link_url?: string | null
          media?: NonNullable<Json>
          org_id?: string
          per_platform?: Json | null
          planned_for?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          zernio_post_ids?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "posts_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      product_batch_items: {
        Row: {
          approval: string
          asset_id: string | null
          attempts: number
          batch_id: string
          created_at: string
          environment: string
          error: string | null
          gen_node_id: string | null
          id: string
          influencer_id: string | null
          model: string
          next_attempt_at: string
          node_run_id: string | null
          org_id: string
          preview: boolean
          product_index: number
          product_title: string
          shot: string
          status: string
          updated_at: string
          variation: number
        }
        ComputedFields: never
        Insert: {
          approval?: string
          asset_id?: string | null
          attempts?: number
          batch_id: string
          created_at?: string
          environment: string
          error?: string | null
          gen_node_id?: string | null
          id?: string
          influencer_id?: string | null
          model: string
          next_attempt_at?: string
          node_run_id?: string | null
          org_id: string
          preview?: boolean
          product_index: number
          product_title: string
          shot: string
          status?: string
          updated_at?: string
          variation: number
        }
        Update: {
          approval?: string
          asset_id?: string | null
          attempts?: number
          batch_id?: string
          created_at?: string
          environment?: string
          error?: string | null
          gen_node_id?: string | null
          id?: string
          influencer_id?: string | null
          model?: string
          next_attempt_at?: string
          node_run_id?: string | null
          org_id?: string
          preview?: boolean
          product_index?: number
          product_title?: string
          shot?: string
          status?: string
          updated_at?: string
          variation?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_batch_items_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batch_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "product_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batch_items_gen_node_id_fkey"
            columns: ["gen_node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batch_items_influencer_id_fkey"
            columns: ["influencer_id"]
            isOneToOne: false
            referencedRelation: "influencers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batch_items_node_run_id_fkey"
            columns: ["node_run_id"]
            isOneToOne: false
            referencedRelation: "node_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batch_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "product_batch_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "product_batch_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      product_batches: {
        Row: {
          actor_id: string | null
          actor_kind: string
          canvas_id: string | null
          created_at: string
          id: string
          model: string
          name: string
          org_id: string
          preview_model: string
          products_node_id: string | null
          project_id: string
          spec: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_kind?: string
          canvas_id?: string | null
          created_at?: string
          id?: string
          model: string
          name: string
          org_id: string
          preview_model: string
          products_node_id?: string | null
          project_id: string
          spec?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          actor_kind?: string
          canvas_id?: string | null
          created_at?: string
          id?: string
          model?: string
          name?: string
          org_id?: string
          preview_model?: string
          products_node_id?: string | null
          project_id?: string
          spec?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_batches_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "canvases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "product_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "product_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batches_products_node_id_fkey"
            columns: ["products_node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batches_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      product_events: {
        Row: {
          anonymous_id: string | null
          created_at: string
          event: string
          id: string
          org_id: string | null
          props: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anonymous_id?: string | null
          created_at?: string
          event: string
          id?: string
          org_id?: string | null
          props?: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          anonymous_id?: string | null
          created_at?: string
          event?: string
          id?: string
          org_id?: string | null
          props?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "product_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "product_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          available: boolean | null
          brand_id: string | null
          compare_at_price: number | null
          created_at: string
          currency: string | null
          description: string | null
          external_id: string
          handle: string | null
          id: string
          images: Json | null
          node_id: string | null
          options: Json | null
          org_id: string
          platform: string
          price: number | null
          product_type: string | null
          project_id: string | null
          sku: string | null
          store_url: string | null
          synced_at: string
          tags: string[] | null
          title: string
          updated_at: string
          url: string | null
          variants: Json | null
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          available?: boolean | null
          brand_id?: string | null
          compare_at_price?: number | null
          created_at?: string
          currency?: string | null
          description?: string | null
          external_id: string
          handle?: string | null
          id?: string
          images?: Json | null
          node_id?: string | null
          options?: Json | null
          org_id: string
          platform: string
          price?: number | null
          product_type?: string | null
          project_id?: string | null
          sku?: string | null
          store_url?: string | null
          synced_at?: string
          tags?: string[] | null
          title: string
          updated_at?: string
          url?: string | null
          variants?: Json | null
          vendor?: string | null
        }
        Update: {
          available?: boolean | null
          brand_id?: string | null
          compare_at_price?: number | null
          created_at?: string
          currency?: string | null
          description?: string | null
          external_id?: string
          handle?: string | null
          id?: string
          images?: Json | null
          node_id?: string | null
          options?: Json | null
          org_id?: string
          platform?: string
          price?: number | null
          product_type?: string | null
          project_id?: string | null
          sku?: string | null
          store_url?: string | null
          synced_at?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          url?: string | null
          variants?: Json | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "products_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "products_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active_org_id: string | null
          agent_memory: string | null
          agent_memory_updated_at: string | null
          audience: string | null
          avatar_upload_url: string | null
          avatar_url: string | null
          campaign_template_at: string | null
          created_at: string
          email: string
          first_name: string | null
          found_via: string | null
          id: string
          last_name: string | null
          name: string | null
          onboarding_profile_at: string | null
          onboarding_seen_at: string | null
          onboarding_status: string | null
          role_other: string | null
          signup_campaign: string | null
          team_size: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
          work_role: string | null
          work_setting: string | null
        }
        ComputedFields: never
        Insert: {
          active_org_id?: string | null
          agent_memory?: string | null
          agent_memory_updated_at?: string | null
          audience?: string | null
          avatar_upload_url?: string | null
          avatar_url?: string | null
          campaign_template_at?: string | null
          created_at?: string
          email: string
          first_name?: string | null
          found_via?: string | null
          id: string
          last_name?: string | null
          name?: string | null
          onboarding_profile_at?: string | null
          onboarding_seen_at?: string | null
          onboarding_status?: string | null
          role_other?: string | null
          signup_campaign?: string | null
          team_size?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          work_role?: string | null
          work_setting?: string | null
        }
        Update: {
          active_org_id?: string | null
          agent_memory?: string | null
          agent_memory_updated_at?: string | null
          audience?: string | null
          avatar_upload_url?: string | null
          avatar_url?: string | null
          campaign_template_at?: string | null
          created_at?: string
          email?: string
          first_name?: string | null
          found_via?: string | null
          id?: string
          last_name?: string | null
          name?: string | null
          onboarding_profile_at?: string | null
          onboarding_seen_at?: string | null
          onboarding_status?: string | null
          role_other?: string | null
          signup_campaign?: string | null
          team_size?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          work_role?: string | null
          work_setting?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_active_org_id_fkey"
            columns: ["active_org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "profiles_active_org_id_fkey"
            columns: ["active_org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "profiles_active_org_id_fkey"
            columns: ["active_org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      project_library: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          org_id: string
          project_id: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          name: string
          org_id: string
          project_id: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          org_id?: string
          project_id?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "project_library_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_library_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_library_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_library_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          created_at: string
          guest: boolean
          org_id: string
          project_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest?: boolean
          org_id: string
          project_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          guest?: boolean
          org_id?: string
          project_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_presence: {
        Row: {
          device: string | null
          last_seen_at: string
          org_id: string
          project_id: string
          since: string
          surface: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          device?: string | null
          last_seen_at?: string
          org_id: string
          project_id: string
          since?: string
          surface: string
          user_id: string
          user_name: string
        }
        Update: {
          device?: string | null
          last_seen_at?: string
          org_id?: string
          project_id?: string
          since?: string
          surface?: string
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_presence_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_presence_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_presence_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_presence_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          archived_at: string | null
          brand_id: string | null
          created_at: string
          id: string
          last_edited_at: string
          mode: Database["public"]["Enums"]["project_mode"]
          name: string
          org_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          brand_id?: string | null
          created_at?: string
          id?: string
          last_edited_at?: string
          mode?: Database["public"]["Enums"]["project_mode"]
          name: string
          org_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          brand_id?: string | null
          created_at?: string
          id?: string
          last_edited_at?: string
          mode?: Database["public"]["Enums"]["project_mode"]
          name?: string
          org_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      prompt_skills: {
        Row: {
          actor_id: string
          actor_kind: string
          agent_key: string | null
          body: string
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_kind: string
          agent_key?: string | null
          body: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          actor_kind?: string
          agent_key?: string | null
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prompt_skills_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prompt_skills_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "prompt_skills_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "prompt_skills_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          created_at: string
          endpoint: string
          keys: NonNullable<Json>
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          keys: NonNullable<Json>
          org_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          keys?: NonNullable<Json>
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "push_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "push_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_images: {
        Row: {
          created_at: string
          height: number | null
          id: string
          mime_type: string | null
          name: string
          org_id: string | null
          sort_order: number
          storage_path: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          mime_type?: string | null
          name: string
          org_id?: string | null
          sort_order?: number
          storage_path: string
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          mime_type?: string | null
          name?: string
          org_id?: string | null
          sort_order?: number
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reference_images_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "reference_images_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "reference_images_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          accepted_at: string | null
          created_at: string
          id: string
          invite_id: string | null
          invitee_email: string
          invitee_id: string | null
          inviter_id: string
          org_id: string
          qualified_at: string | null
          rewarded_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invite_id?: string | null
          invitee_email: string
          invitee_id?: string | null
          inviter_id: string
          org_id: string
          qualified_at?: string | null
          rewarded_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invite_id?: string | null
          invitee_email?: string
          invitee_id?: string | null
          inviter_id?: string
          org_id?: string
          qualified_at?: string | null
          rewarded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "orgs_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "referrals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "referrals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_events: {
        Row: {
          action: string | null
          dedupe_key: string
          delivered_at: string | null
          event: string | null
          hook_id: string
          host_id: string
          id: string
          kind: string
          org_id: string
          payload: NonNullable<Json>
          received_at: string
          routine_id: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          dedupe_key: string
          delivered_at?: string | null
          event?: string | null
          hook_id: string
          host_id: string
          id?: string
          kind: string
          org_id: string
          payload?: NonNullable<Json>
          received_at?: string
          routine_id: string
        }
        Update: {
          action?: string | null
          dedupe_key?: string
          delivered_at?: string | null
          event?: string | null
          hook_id?: string
          host_id?: string
          id?: string
          kind?: string
          org_id?: string
          payload?: NonNullable<Json>
          received_at?: string
          routine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_events_hook_id_fkey"
            columns: ["hook_id"]
            isOneToOne: false
            referencedRelation: "routine_hooks"
            referencedColumns: ["hook_id"]
          },
          {
            foreignKeyName: "routine_events_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "routine_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "routine_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_hooks: {
        Row: {
          created_at: string
          hook_id: string
          host_id: string
          org_id: string
          routine_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hook_id: string
          host_id: string
          org_id: string
          routine_id: string
        }
        Update: {
          created_at?: string
          hook_id?: string
          host_id?: string
          org_id?: string
          routine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_hooks_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_hooks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "routine_hooks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "routine_hooks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      share_comments: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          org_id: string
          parent_id: string | null
          resolve_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          revision_id: string | null
          selector: string
          session_id: string
          source_col: number
          source_file: string
          source_line: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          body: string
          created_at?: string
          id?: string
          org_id: string
          parent_id?: string | null
          resolve_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          revision_id?: string | null
          selector: string
          session_id: string
          source_col: number
          source_file: string
          source_line: number
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          org_id?: string
          parent_id?: string | null
          resolve_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          revision_id?: string | null
          selector?: string
          session_id?: string
          source_col?: number
          source_file?: string
          source_line?: number
        }
        Relationships: [
          {
            foreignKeyName: "share_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "share_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_comments_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "share_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_comments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "share_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      share_members: {
        Row: {
          joined_at: string
          org_id: string
          removed_at: string | null
          role: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          org_id: string
          removed_at?: string | null
          role: string
          session_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          org_id?: string
          removed_at?: string | null
          role?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_members_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "share_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      share_revisions: {
        Row: {
          author_id: string
          changes: NonNullable<Json>
          created_at: string
          id: string
          number: number
          org_id: string
          session_id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          number: number
          org_id: string
          session_id: string
          summary: string
        }
        Update: {
          author_id?: string
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          number?: number
          org_id?: string
          session_id?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_revisions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "share_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      share_sessions: {
        Row: {
          closed_at: string | null
          expires_at: string
          host_user_id: string
          id: string
          last_seen_at: string | null
          org_id: string
          project_id: string
          project_name: string
          snapshot_path: string | null
          started_at: string
          status: string
          team_project_id: string | null
          visibility: string
          visitor_role: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          expires_at: string
          host_user_id: string
          id: string
          last_seen_at?: string | null
          org_id: string
          project_id: string
          project_name: string
          snapshot_path?: string | null
          started_at?: string
          status?: string
          team_project_id?: string | null
          visibility?: string
          visitor_role: string
        }
        Update: {
          closed_at?: string | null
          expires_at?: string
          host_user_id?: string
          id?: string
          last_seen_at?: string | null
          org_id?: string
          project_id?: string
          project_name?: string
          snapshot_path?: string | null
          started_at?: string
          status?: string
          team_project_id?: string | null
          visibility?: string
          visitor_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "cloud_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_sessions_team_project_id_fkey"
            columns: ["team_project_id"]
            isOneToOne: false
            referencedRelation: "team_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      share_verdicts: {
        Row: {
          decided_at: string
          note: string | null
          org_id: string
          reviewer_id: string
          reviewer_name: string
          revision_id: string
          session_id: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string
          note?: string | null
          org_id: string
          reviewer_id: string
          reviewer_name: string
          revision_id: string
          session_id: string
          verdict: string
        }
        Update: {
          decided_at?: string
          note?: string | null
          org_id?: string
          reviewer_id?: string
          reviewer_name?: string
          revision_id?: string
          session_id?: string
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_verdicts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_verdicts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "share_verdicts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_verdicts_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "share_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_verdicts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "share_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      site_drafts: {
        Row: {
          field_key: string
          kind: string
          org_id: string
          origin: string
          original: string
          route: string
          status: string
          text: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          field_key: string
          kind?: string
          org_id: string
          origin: string
          original: string
          route: string
          status?: string
          text: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Update: {
          field_key?: string
          kind?: string
          org_id?: string
          origin?: string
          original?: string
          route?: string
          status?: string
          text?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      site_entry_drafts: {
        Row: {
          op: string
          org_id: string
          origin: string
          path: string
          text: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          op: string
          org_id: string
          origin: string
          path: string
          text?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Update: {
          op?: string
          org_id?: string
          origin?: string
          path?: string
          text?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_entry_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_entry_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_entry_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      site_publishes: {
        Row: {
          commit_sha: string
          created_at: string
          id: string
          message: string
          org_id: string
          origin: string
          parent_sha: string
          paths: string[]
          published_by: string | null
          published_by_name: string
          undone_at: string | null
          undone_by: string | null
        }
        ComputedFields: never
        Insert: {
          commit_sha: string
          created_at?: string
          id?: string
          message: string
          org_id: string
          origin: string
          parent_sha: string
          paths: string[]
          published_by?: string | null
          published_by_name?: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          commit_sha?: string
          created_at?: string
          id?: string
          message?: string
          org_id?: string
          origin?: string
          parent_sha?: string
          paths?: string[]
          published_by?: string | null
          published_by_name?: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_publishes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_publishes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_publishes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      site_schedules: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_email: string
          created_by_name: string
          error: string | null
          finished_at: string | null
          id: string
          org_id: string
          origin: string
          run_at: string
          snapshot: NonNullable<Json>
          started_at: string | null
          status: string
          surface: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_email?: string
          created_by_name?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          org_id: string
          origin: string
          run_at: string
          snapshot: NonNullable<Json>
          started_at?: string | null
          status?: string
          surface?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_email?: string
          created_by_name?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          org_id?: string
          origin?: string
          run_at?: string
          snapshot?: NonNullable<Json>
          started_at?: string | null
          status?: string
          surface?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_schedules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_schedules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "site_schedules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          avatar_url: string | null
          brand_id: string
          connected_at: string | null
          created_at: string
          display_name: string | null
          handle: string | null
          id: string
          last_error: string | null
          org_id: string
          platform: string
          status: string
          updated_at: string
          zernio_account_id: string
          zernio_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          brand_id: string
          connected_at?: string | null
          created_at?: string
          display_name?: string | null
          handle?: string | null
          id?: string
          last_error?: string | null
          org_id: string
          platform: string
          status?: string
          updated_at?: string
          zernio_account_id: string
          zernio_profile_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          brand_id?: string
          connected_at?: string | null
          created_at?: string
          display_name?: string | null
          handle?: string | null
          id?: string
          last_error?: string | null
          org_id?: string
          platform?: string
          status?: string
          updated_at?: string
          zernio_account_id?: string
          zernio_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_accounts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "social_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "social_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          brand_id: string | null
          caption: string | null
          created_at: string
          external_id: string
          fetched_at: string
          handle: string | null
          id: string
          media: Json | null
          metrics: Json | null
          node_id: string
          org_id: string
          permalink: string | null
          platform: string
          posted_at: string | null
          project_id: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          caption?: string | null
          created_at?: string
          external_id: string
          fetched_at?: string
          handle?: string | null
          id?: string
          media?: Json | null
          metrics?: Json | null
          node_id: string
          org_id: string
          permalink?: string | null
          platform: string
          posted_at?: string | null
          project_id?: string | null
        }
        Update: {
          brand_id?: string | null
          caption?: string | null
          created_at?: string
          external_id?: string
          fetched_at?: string
          handle?: string | null
          id?: string
          media?: Json | null
          metrics?: Json | null
          node_id?: string
          org_id?: string
          permalink?: string | null
          platform?: string
          posted_at?: string | null
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "social_posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "social_posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      store_events: {
        Row: {
          environment: string
          id: string
          org_id: string
          outcome: string
          payload: NonNullable<Json>
          product_id: string | null
          received_at: string
          store: string
          type: string
        }
        ComputedFields: never
        Insert: {
          environment: string
          id: string
          org_id: string
          outcome: string
          payload: NonNullable<Json>
          product_id?: string | null
          received_at?: string
          store: string
          type: string
        }
        Update: {
          environment?: string
          id?: string
          org_id?: string
          outcome?: string
          payload?: NonNullable<Json>
          product_id?: string | null
          received_at?: string
          store?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "store_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "store_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      team_projects: {
        Row: {
          branch: string | null
          created_at: string
          created_by: string
          framework: string | null
          id: string
          last_edited_at: string | null
          last_edited_by: string | null
          last_edited_by_name: string | null
          last_opened_at: string
          name: string
          org_id: string
          personal_of: string | null
          repo: string | null
        }
        ComputedFields: never
        Insert: {
          branch?: string | null
          created_at?: string
          created_by: string
          framework?: string | null
          id?: string
          last_edited_at?: string | null
          last_edited_by?: string | null
          last_edited_by_name?: string | null
          last_opened_at?: string
          name: string
          org_id: string
          personal_of?: string | null
          repo?: string | null
        }
        Update: {
          branch?: string | null
          created_at?: string
          created_by?: string
          framework?: string | null
          id?: string
          last_edited_at?: string | null
          last_edited_by?: string | null
          last_edited_by_name?: string | null
          last_opened_at?: string
          name?: string
          org_id?: string
          personal_of?: string | null
          repo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "team_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "team_projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      techniques: {
        Row: {
          actor_id: string
          actor_kind: string
          agent_key: string | null
          created_at: string
          deleted_at: string | null
          id: string
          inputs: NonNullable<Json>
          name: string
          org_id: string
          outputs: NonNullable<Json>
          plan: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_kind: string
          agent_key?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          inputs?: NonNullable<Json>
          name: string
          org_id: string
          outputs?: NonNullable<Json>
          plan: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          actor_kind?: string
          agent_key?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          inputs?: NonNullable<Json>
          name?: string
          org_id?: string
          outputs?: NonNullable<Json>
          plan?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "techniques_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "techniques_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "techniques_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "techniques_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_agent_sends: {
        Row: {
          agent: string
          chars: number
          host_id: string
          id: string
          org_id: string
          project: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          agent: string
          chars: number
          host_id: string
          id?: string
          org_id: string
          project: string
          sent_at?: string
        }
        Update: {
          agent?: string
          chars?: number
          host_id?: string
          id?: string
          org_id?: string
          project?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_agent_sends_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_agent_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "telegram_agent_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "telegram_agent_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_link_tokens: {
        Row: {
          created_at: string
          expires_at: string
          org_id: string
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          org_id: string
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          org_id?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_link_tokens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "telegram_link_tokens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "telegram_link_tokens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_links: {
        Row: {
          chat_id: number
          created_at: string
          org_id: string
          state: NonNullable<Json>
          telegram_user_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          created_at?: string
          org_id: string
          state?: NonNullable<Json>
          telegram_user_id: number
          user_id: string
        }
        Update: {
          chat_id?: number
          created_at?: string
          org_id?: string
          state?: NonNullable<Json>
          telegram_user_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "telegram_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "telegram_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      update_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      usage_event_kinds: {
        Row: {
          event: string
        }
        ComputedFields: never
        Insert: {
          event: string
        }
        Update: {
          event?: string
        }
        Relationships: []
      }
      usage_events: {
        Row: {
          action: string | null
          agent: string | null
          arch: string
          area: string | null
          breakpoint: string | null
          browser: string | null
          browser_major: number | null
          category: string | null
          chat_count: number | null
          choice: string | null
          ci: boolean | null
          city: string | null
          component_bucket: string | null
          container: boolean | null
          control: string | null
          country: string | null
          cpu_bucket: string | null
          created_at: string
          device: string
          device_id: string | null
          diff_count: number | null
          duration_ms: number | null
          edit_count: number | null
          edit_kind: string | null
          editor: string
          error_class: string | null
          error_hint: string | null
          event: string
          ext_version: string
          file_ext: string | null
          files_count: number | null
          form_factor: string | null
          framework: string | null
          framework_version: string | null
          host: string | null
          host_version: string | null
          id: string
          impact: string | null
          install_id: string
          item: string | null
          launched_by: string | null
          library_category: string | null
          library_item: string | null
          lines_added: number | null
          lines_removed: number | null
          live_count: number | null
          message_count: number | null
          mode: string | null
          monorepo: boolean | null
          node_major: number | null
          os: string
          outcome: string | null
          package_manager: string | null
          prop_category: string | null
          prop_count: number | null
          ram_bucket: string | null
          region: string | null
          repo_default_branch: string | null
          repo_hash: string | null
          repo_host: string | null
          repo_name: string | null
          repo_visibility: string | null
          session_id: string
          signed_in: boolean | null
          size_bucket: string | null
          source: string | null
          state: string | null
          step: string | null
          styling: string | null
          target: string | null
          tier: string | null
          tool: string | null
          tool_count: number | null
          tty: boolean | null
          typescript: boolean | null
          variant: string | null
          viewport_bucket: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          agent?: string | null
          arch: string
          area?: string | null
          breakpoint?: string | null
          browser?: string | null
          browser_major?: number | null
          category?: string | null
          chat_count?: number | null
          choice?: string | null
          ci?: boolean | null
          city?: string | null
          component_bucket?: string | null
          container?: boolean | null
          control?: string | null
          country?: string | null
          cpu_bucket?: string | null
          created_at?: string
          device: string
          device_id?: string | null
          diff_count?: number | null
          duration_ms?: number | null
          edit_count?: number | null
          edit_kind?: string | null
          editor: string
          error_class?: string | null
          error_hint?: string | null
          event: string
          ext_version: string
          file_ext?: string | null
          files_count?: number | null
          form_factor?: string | null
          framework?: string | null
          framework_version?: string | null
          host?: string | null
          host_version?: string | null
          id?: string
          impact?: string | null
          install_id: string
          item?: string | null
          launched_by?: string | null
          library_category?: string | null
          library_item?: string | null
          lines_added?: number | null
          lines_removed?: number | null
          live_count?: number | null
          message_count?: number | null
          mode?: string | null
          monorepo?: boolean | null
          node_major?: number | null
          os: string
          outcome?: string | null
          package_manager?: string | null
          prop_category?: string | null
          prop_count?: number | null
          ram_bucket?: string | null
          region?: string | null
          repo_default_branch?: string | null
          repo_hash?: string | null
          repo_host?: string | null
          repo_name?: string | null
          repo_visibility?: string | null
          session_id: string
          signed_in?: boolean | null
          size_bucket?: string | null
          source?: string | null
          state?: string | null
          step?: string | null
          styling?: string | null
          target?: string | null
          tier?: string | null
          tool?: string | null
          tool_count?: number | null
          tty?: boolean | null
          typescript?: boolean | null
          variant?: string | null
          viewport_bucket?: string | null
        }
        Update: {
          action?: string | null
          agent?: string | null
          arch?: string
          area?: string | null
          breakpoint?: string | null
          browser?: string | null
          browser_major?: number | null
          category?: string | null
          chat_count?: number | null
          choice?: string | null
          ci?: boolean | null
          city?: string | null
          component_bucket?: string | null
          container?: boolean | null
          control?: string | null
          country?: string | null
          cpu_bucket?: string | null
          created_at?: string
          device?: string
          device_id?: string | null
          diff_count?: number | null
          duration_ms?: number | null
          edit_count?: number | null
          edit_kind?: string | null
          editor?: string
          error_class?: string | null
          error_hint?: string | null
          event?: string
          ext_version?: string
          file_ext?: string | null
          files_count?: number | null
          form_factor?: string | null
          framework?: string | null
          framework_version?: string | null
          host?: string | null
          host_version?: string | null
          id?: string
          impact?: string | null
          install_id?: string
          item?: string | null
          launched_by?: string | null
          library_category?: string | null
          library_item?: string | null
          lines_added?: number | null
          lines_removed?: number | null
          live_count?: number | null
          message_count?: number | null
          mode?: string | null
          monorepo?: boolean | null
          node_major?: number | null
          os?: string
          outcome?: string | null
          package_manager?: string | null
          prop_category?: string | null
          prop_count?: number | null
          ram_bucket?: string | null
          region?: string | null
          repo_default_branch?: string | null
          repo_hash?: string | null
          repo_host?: string | null
          repo_name?: string | null
          repo_visibility?: string | null
          session_id?: string
          signed_in?: boolean | null
          size_bucket?: string | null
          source?: string | null
          state?: string | null
          step?: string | null
          styling?: string | null
          target?: string | null
          tier?: string | null
          tool?: string | null
          tool_count?: number | null
          tty?: boolean | null
          typescript?: boolean | null
          variant?: string | null
          viewport_bucket?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_event_fkey"
            columns: ["event"]
            isOneToOne: false
            referencedRelation: "usage_event_kinds"
            referencedColumns: ["event"]
          },
        ]
      }
      user_age_verifications: {
        Row: {
          id: string
          method: string
          provider: string
          provider_session_id: string | null
          result: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          method: string
          provider: string
          provider_session_id?: string | null
          result: string
          user_id: string
          verified_at?: string
        }
        Update: {
          id?: string
          method?: string
          provider?: string
          provider_session_id?: string | null
          result?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_age_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_cloud_tokens: {
        Row: {
          account_label: string | null
          created_at: string
          provider: string
          tokens_sealed: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_label?: string | null
          created_at?: string
          provider: string
          tokens_sealed: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_label?: string | null
          created_at?: string
          provider?: string
          tokens_sealed?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_cloud_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_connected_accounts: {
        Row: {
          account_label: string | null
          connected_account_id: string
          created_at: string
          org_id: string
          status: string
          toolkit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_label?: string | null
          connected_account_id: string
          created_at?: string
          org_id: string
          status?: string
          toolkit: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_label?: string | null
          connected_account_id?: string
          created_at?: string
          org_id?: string
          status?: string
          toolkit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_connected_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "user_connected_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "user_connected_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_connected_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_emails: {
        Row: {
          kind: string
          ref_id: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          ref_id: string
          sent_at?: string
          user_id: string
        }
        Update: {
          kind?: string
          ref_id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_figma_tokens: {
        Row: {
          created_at: string
          token_sealed: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          token_sealed: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          token_sealed?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_figma_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_renders: {
        Row: {
          attempts: number
          brand_id: string | null
          claimed_at: string | null
          cover_url: string | null
          created_at: string
          duration_seconds: number | null
          error: string | null
          finished_at: string | null
          id: string
          media_url: string | null
          model: string | null
          org_id: string
          persist_opts: Json | null
          post_id: string | null
          prompt: string | null
          resolution: string | null
          status: string
          submitted_at: string
          task_id: string
          thread_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          brand_id?: string | null
          claimed_at?: string | null
          cover_url?: string | null
          created_at?: string
          duration_seconds?: number | null
          error?: string | null
          finished_at?: string | null
          id?: string
          media_url?: string | null
          model?: string | null
          org_id: string
          persist_opts?: Json | null
          post_id?: string | null
          prompt?: string | null
          resolution?: string | null
          status?: string
          submitted_at?: string
          task_id: string
          thread_id?: string | null
          user_id?: string | null
        }
        Update: {
          attempts?: number
          brand_id?: string | null
          claimed_at?: string | null
          cover_url?: string | null
          created_at?: string
          duration_seconds?: number | null
          error?: string | null
          finished_at?: string | null
          id?: string
          media_url?: string | null
          model?: string | null
          org_id?: string
          persist_opts?: Json | null
          post_id?: string | null
          prompt?: string | null
          resolution?: string | null
          status?: string
          submitted_at?: string
          task_id?: string
          thread_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "video_renders_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_renders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_addon_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "video_renders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "billing_subscriptions"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "video_renders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_renders_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_renders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      admin_editor_events: {
        Row: {
          action: string | null
          agent: string | null
          arch: string | null
          area: string | null
          breakpoint: string | null
          browser: string | null
          browser_major: number | null
          category: string | null
          chat_count: number | null
          choice: string | null
          ci: boolean | null
          city: string | null
          component_bucket: string | null
          container: boolean | null
          control: string | null
          country: string | null
          cpu_bucket: string | null
          created_at: string | null
          device: string | null
          device_id: string | null
          diff_count: number | null
          duration_ms: number | null
          edit_count: number | null
          edit_kind: string | null
          editor: string | null
          error_class: string | null
          error_hint: string | null
          event: string | null
          ext_version: string | null
          file_ext: string | null
          files_count: number | null
          form_factor: string | null
          framework: string | null
          framework_version: string | null
          host: string | null
          host_version: string | null
          id: string | null
          impact: string | null
          install_id: string | null
          item: string | null
          launched_by: string | null
          library_category: string | null
          library_item: string | null
          lines_added: number | null
          lines_removed: number | null
          live_count: number | null
          message_count: number | null
          mode: string | null
          monorepo: boolean | null
          node_major: number | null
          os: string | null
          outcome: string | null
          package_manager: string | null
          prop_category: string | null
          prop_count: number | null
          ram_bucket: string | null
          region: string | null
          repo_default_branch: string | null
          repo_hash: string | null
          repo_host: string | null
          repo_name: string | null
          repo_visibility: string | null
          session_id: string | null
          signed_in: boolean | null
          size_bucket: string | null
          source: string | null
          state: string | null
          step: string | null
          styling: string | null
          target: string | null
          tier: string | null
          tool: string | null
          tool_count: number | null
          tty: boolean | null
          typescript: boolean | null
          variant: string | null
          viewport_bucket: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          agent?: string | null
          arch?: string | null
          area?: string | null
          breakpoint?: string | null
          browser?: string | null
          browser_major?: number | null
          category?: string | null
          chat_count?: number | null
          choice?: string | null
          ci?: boolean | null
          city?: string | null
          component_bucket?: string | null
          container?: boolean | null
          control?: string | null
          country?: string | null
          cpu_bucket?: string | null
          created_at?: string | null
          device?: string | null
          device_id?: string | null
          diff_count?: number | null
          duration_ms?: number | null
          edit_count?: number | null
          edit_kind?: string | null
          editor?: string | null
          error_class?: string | null
          error_hint?: string | null
          event?: string | null
          ext_version?: string | null
          file_ext?: string | null
          files_count?: number | null
          form_factor?: string | null
          framework?: string | null
          framework_version?: string | null
          host?: string | null
          host_version?: string | null
          id?: string | null
          impact?: string | null
          install_id?: string | null
          item?: string | null
          launched_by?: string | null
          library_category?: string | null
          library_item?: string | null
          lines_added?: number | null
          lines_removed?: number | null
          live_count?: number | null
          message_count?: number | null
          mode?: string | null
          monorepo?: boolean | null
          node_major?: number | null
          os?: string | null
          outcome?: string | null
          package_manager?: string | null
          prop_category?: string | null
          prop_count?: number | null
          ram_bucket?: string | null
          region?: string | null
          repo_default_branch?: string | null
          repo_hash?: string | null
          repo_host?: string | null
          repo_name?: string | null
          repo_visibility?: string | null
          session_id?: string | null
          signed_in?: boolean | null
          size_bucket?: string | null
          source?: string | null
          state?: string | null
          step?: string | null
          styling?: string | null
          target?: string | null
          tier?: string | null
          tool?: string | null
          tool_count?: number | null
          tty?: boolean | null
          typescript?: boolean | null
          variant?: string | null
          viewport_bucket?: string | null
        }
        Update: {
          action?: string | null
          agent?: string | null
          arch?: string | null
          area?: string | null
          breakpoint?: string | null
          browser?: string | null
          browser_major?: number | null
          category?: string | null
          chat_count?: number | null
          choice?: string | null
          ci?: boolean | null
          city?: string | null
          component_bucket?: string | null
          container?: boolean | null
          control?: string | null
          country?: string | null
          cpu_bucket?: string | null
          created_at?: string | null
          device?: string | null
          device_id?: string | null
          diff_count?: number | null
          duration_ms?: number | null
          edit_count?: number | null
          edit_kind?: string | null
          editor?: string | null
          error_class?: string | null
          error_hint?: string | null
          event?: string | null
          ext_version?: string | null
          file_ext?: string | null
          files_count?: number | null
          form_factor?: string | null
          framework?: string | null
          framework_version?: string | null
          host?: string | null
          host_version?: string | null
          id?: string | null
          impact?: string | null
          install_id?: string | null
          item?: string | null
          launched_by?: string | null
          library_category?: string | null
          library_item?: string | null
          lines_added?: number | null
          lines_removed?: number | null
          live_count?: number | null
          message_count?: number | null
          mode?: string | null
          monorepo?: boolean | null
          node_major?: number | null
          os?: string | null
          outcome?: string | null
          package_manager?: string | null
          prop_category?: string | null
          prop_count?: number | null
          ram_bucket?: string | null
          region?: string | null
          repo_default_branch?: string | null
          repo_hash?: string | null
          repo_host?: string | null
          repo_name?: string | null
          repo_visibility?: string | null
          session_id?: string | null
          signed_in?: boolean | null
          size_bucket?: string | null
          source?: string | null
          state?: string | null
          step?: string | null
          styling?: string | null
          target?: string | null
          tier?: string | null
          tool?: string | null
          tool_count?: number | null
          tty?: boolean | null
          typescript?: boolean | null
          variant?: string | null
          viewport_bucket?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_event_fkey"
            columns: ["event"]
            isOneToOne: false
            referencedRelation: "usage_event_kinds"
            referencedColumns: ["event"]
          },
        ]
      }
      billing_addon_subscriptions: {
        Row: {
          billing_interval: string | null
          cancel_at: string | null
          cancel_at_period_end: boolean | null
          currency: string | null
          customer_id: string | null
          id: string | null
          item_id: string | null
          item_quantity: number | null
          kind: string | null
          org_id: string | null
          payment_failed_at: string | null
          pending_lookup_key: string | null
          pending_price_id: string | null
          period_end: string | null
          price_id: string | null
          price_lookup_key: string | null
          schedule_id: string | null
          status: string | null
          synced_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      billing_signals: {
        Row: {
          amount: number | null
          currency: string | null
          kind: string | null
          org_id: string | null
          ref: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      billing_subscriptions: {
        Row: {
          billing_interval: string | null
          cancel_at: string | null
          cancel_at_period_end: boolean | null
          currency: string | null
          customer_id: string | null
          editors: number | null
          id: string | null
          item_id: string | null
          item_quantity: number | null
          org_id: string | null
          payment_failed_at: string | null
          pending_price_id: string | null
          period_end: string | null
          price_id: string | null
          price_lookup_key: string | null
          schedule_id: string | null
          status: string | null
          synced_at: string | null
          trial_end: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      canvas_debug_sessions: {
        Row: {
          backend: string | null
          canvas_id: string | null
          device: string | null
          ended_cleanly: boolean | null
          first_at: string | null
          last_at: string | null
          last_seq: number | null
          lines: number | null
          lost_lines: number | null
          previous_crashed: boolean | null
          previous_session: string | null
          session: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      canvas_perf_sessions: {
        Row: {
          all_frames_ms: number | null
          backend: string | null
          before: Json | null
          canvas_id: string | null
          created_at: string | null
          device: string | null
          device_lost: number | null
          died_before: number | null
          doc_bytes: number | null
          edit_p50_ms: number | null
          edit_p95_ms: number | null
          fallbacks: number | null
          first_content_ms: number | null
          frames: number | null
          gestures: Json | null
          height: number | null
          id: string | null
          last_error: string | null
          max_texture: number | null
          nodes: number | null
          platform: string | null
          reason: string | null
          session_id: string | null
          session_ms: number | null
          sharp_ms: number | null
          texture_mb: number | null
          user_id: string | null
          visible: number | null
          wasm_mb: number | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          all_frames_ms?: never
          backend?: never
          before?: never
          canvas_id?: never
          created_at?: string | null
          device?: never
          device_lost?: never
          died_before?: never
          doc_bytes?: never
          edit_p50_ms?: never
          edit_p95_ms?: never
          fallbacks?: never
          first_content_ms?: never
          frames?: never
          gestures?: never
          height?: never
          id?: string | null
          last_error?: never
          max_texture?: never
          nodes?: never
          platform?: never
          reason?: never
          session_id?: never
          session_ms?: never
          sharp_ms?: never
          texture_mb?: never
          user_id?: string | null
          visible?: never
          wasm_mb?: never
          width?: never
        }
        Update: {
          all_frames_ms?: never
          backend?: never
          before?: never
          canvas_id?: never
          created_at?: string | null
          device?: never
          device_lost?: never
          died_before?: never
          doc_bytes?: never
          edit_p50_ms?: never
          edit_p95_ms?: never
          fallbacks?: never
          first_content_ms?: never
          frames?: never
          gestures?: never
          height?: never
          id?: string | null
          last_error?: never
          max_texture?: never
          nodes?: never
          platform?: never
          reason?: never
          session_id?: never
          session_ms?: never
          sharp_ms?: never
          texture_mb?: never
          user_id?: string | null
          visible?: never
          wasm_mb?: never
          width?: never
        }
        Relationships: []
      }
      product_funnel_daily: {
        Row: {
          day: string | null
          event: string | null
          events: number | null
          people: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      addon_kind: { Args: { _raw: Json }; Returns: string }
      addon_kind_of_invoice: { Args: { _raw: Json }; Returns: string }
      addon_kind_of_metadata: { Args: { _metadata: Json }; Returns: string }
      admin_active_now: { Args: { p_now: string }; Returns: Json }
      admin_agent_only_installs: {
        Args: Record<PropertyKey, never>
        Returns: {
          install_id: string
        }[]
      }
      cloud_chat_list: {
        Args: { p_author: string; p_limit: number; p_project: string }
        Returns: {
          agent_name: string
          created_at: string
          created_by: string
          first_mid: string
          first_sealed: string
          id: string
          machine_chat: string
          org_id: string
          pending: number
          project_id: string
          updated_at: string
        }[]
      }
      admin_countries: {
        Args: { p_from: string; p_to: string }
        Returns: {
          country: string
          installs: number
        }[]
      }
      admin_countries_v2: {
        Args: { p_exclude_internal: boolean; p_from: string; p_to: string }
        Returns: {
          country: string
          installs: number
        }[]
      }
      admin_excluded_installs: {
        Args: { p_exclude: boolean }
        Returns: {
          install_id: string
        }[]
      }
      admin_growth_first_days: {
        Args: { p_metric: string }
        Returns: {
          day: string
          installs: number
        }[]
      }
      admin_growth_first_days_v2: {
        Args: { p_exclude_internal: boolean; p_metric: string }
        Returns: {
          day: string
          installs: number
        }[]
      }
      admin_internal_devices_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          added_at: string
          device_id: string
          events: number
          label: string
        }[]
      }
      admin_projects_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_retention: {
        Args: { p_from: string; p_to: string; p_today: string }
        Returns: Json
      }
      admin_retention_v2: {
        Args: {
          p_entry: string
          p_exclude_ci: boolean
          p_from: string
          p_population: string
          p_return: string
          p_to: string
          p_today: string
          p_unit: string
        }
        Returns: Json
      }
      admin_retention_v3: {
        Args: {
          p_entry: string
          p_exclude_ci: boolean
          p_exclude_internal: boolean
          p_from: string
          p_granularity: string
          p_population: string
          p_return: string
          p_to: string
          p_today: string
          p_unit: string
        }
        Returns: Json
      }
      admin_signups_weekly: {
        Args: Record<PropertyKey, never>
        Returns: {
          blocked: number
          confirmed: number
          total: number
          week: string
        }[]
      }
      admin_stickiness: {
        Args: { p_exclude_internal: boolean; p_now: string }
        Returns: {
          dau: number
          mau: number
          population: string
          wau: number
        }[]
      }
      admin_usage_active: {
        Args: { grain: string }
        Returns: {
          anonymous: number
          installs: number
          period: string
          signed_in: number
        }[]
      }
      admin_usage_agents: {
        Args: Record<PropertyKey, never>
        Returns: {
          agent: string
          allowed: number
          cancels: number
          diffs: number
          errors: number
          messages: number
          rejected: number
          reverted: number
          sessions: number
          tool_calls: number
        }[]
      }
      admin_usage_by_editor: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_7d: number
          editor: string
          installs: number
        }[]
      }
      admin_usage_diffs: {
        Args: Record<PropertyKey, never>
        Returns: {
          ai: number
          day: string
          diffs: number
          lines_added: number
          lines_removed: number
          manual: number
          reverted: number
        }[]
      }
      admin_usage_edit_dims: {
        Args: Record<PropertyKey, never>
        Returns: {
          diffs: number
          dim: string
          value: string
        }[]
      }
      admin_usage_errors: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          error_class: string
          event: string
          events: number
          installs: number
        }[]
      }
      admin_usage_features: {
        Args: Record<PropertyKey, never>
        Returns: {
          event: string
          events: number
          installs: number
        }[]
      }
      admin_usage_frameworks: {
        Args: Record<PropertyKey, never>
        Returns: {
          framework: string
          installs: number
          styling: string
        }[]
      }
      admin_usage_funnel_steps: {
        Args: Record<PropertyKey, never>
        Returns: {
          installs: number
          step: string
        }[]
      }
      admin_usage_onboarding: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed: number
          skipped: number
          step: string
          viewed: number
        }[]
      }
      admin_usage_retention: {
        Args: Record<PropertyKey, never>
        Returns: {
          cohort: string
          installs: number
          w1: number
          w2: number
          w4: number
          w8: number
        }[]
      }
      admin_usage_surfaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          editor: string
          ext_version: string
          installs: number
          os: string
        }[]
      }
      admin_usage_weekly_active: {
        Args: Record<PropertyKey, never>
        Returns: {
          editor: string
          installs: number
          week: string
        }[]
      }
      admin_usage_weekly_engagement: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: number
          editors: number
          edits: number
          returning_installs: number
          week: string
        }[]
      }
      ai_spendable: { Args: { _org_id: string }; Returns: number }
      apply_store_event: {
        Args: {
          _environment: string
          _event_id: string
          _grant_credits: number
          _grant_expires_at: string
          _grant_source: string
          _org_id: string
          _outcome: string
          _payload: Json
          _plan: string
          _plan_expires_at: string
          _product_id: string
          _revoke_credits: number
          _store: string
          _type: string
        }
        Returns: string
      }
      asset_path_in_reach: {
        Args: { p_org: string; p_path: string }
        Returns: boolean
      }
      auth_admin_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      auth_client_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      auth_editor_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      auth_org_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      auth_project_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      auth_studio_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      billing_grants_ready: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      claim_seat_sync: {
        Args: { p_ms: number; p_org_id: string }
        Returns: boolean
      }
      close_stale_ai_holds: {
        Args: { _older_than: string }
        Returns: {
          released: number
          settled: number
          unbilled_millicredits: number
        }[]
      }
      cloud_env_delete: {
        Args: { p_name: string; p_project: string }
        Returns: undefined
      }
      cloud_env_set: {
        Args: {
          p_name: string
          p_project: string
          p_user: string
          p_value: string
        }
        Returns: undefined
      }
      cloud_env_values: {
        Args: { p_project: string }
        Returns: {
          name: string
          value: string
        }[]
      }
      commit_motion_revision:
        | {
            Args: {
              p_actor_id: string
              p_actor_kind: string
              p_agent_key: string
              p_coalesce_ms: number
              p_doc: Json
              p_expected: number
              p_node_id: string
              p_org_id: string
              p_session_id: string
              p_summary: string
            }
            Returns: number
          }
        | {
            Args: {
              p_actor_id: string
              p_actor_kind: string
              p_agent_key: string
              p_coalesce_ms: number
              p_doc: Json
              p_expected: number
              p_layers: number
              p_node_id: string
              p_org_id: string
              p_session_id: string
              p_summary: string
            }
            Returns: number
          }
      credit_gate: { Args: { _org_id: string }; Returns: number }
      credit_hold: {
        Args: { _amounts: number[]; _keys: string[]; _org_id: string }
        Returns: boolean
      }
      credit_purchased_net: { Args: { _org_id: string }; Returns: number }
      credit_release: {
        Args: { _key: string; _org_id: string }
        Returns: number
      }
      credit_release_stale: { Args: { _older_than: string }; Returns: number }
      credit_spendable: {
        Args: { _model: string; _org_id: string }
        Returns: number
      }
      credit_total_net: { Args: { _org_id: string }; Returns: number }
      credits_epoch: { Args: Record<PropertyKey, never>; Returns: string }
      credits_from_price_id: { Args: { price_id: string }; Returns: number }
      debit_credits: {
        Args: { _amount: number; _org_id: string; _request_id: string }
        Returns: number
      }
      delete_account: { Args: { p_user: string }; Returns: Json }
      embed_node_writable: { Args: { object_name: string }; Returns: boolean }
      feega_credits: { Args: { _value: string }; Returns: number }
      feega_line_is_proration: { Args: { _line: Json }; Returns: boolean }
      feega_line_price: { Args: { _line: Json }; Returns: string }
      feega_line_quantity: { Args: { _line: Json }; Returns: number }
      feega_org_from_metadata: { Args: { _metadata: Json }; Returns: string }
      feega_price_unit_amount: { Args: { price_id: string }; Returns: number }
      grant_checkout_credits: {
        Args: { _checkout_id: string; _credits: number; _org_id: string }
        Returns: boolean
      }
      grant_monthly_credits: {
        Args: {
          _credits: number
          _invoice_id: string
          _org_id: string
          _period_end: string
          _period_key?: string
        }
        Returns: boolean
      }
      grant_store_credits: {
        Args: {
          _credits: number
          _org_id: string
          _period_end: string
          _purchased_at: string
          _transaction_id: string
        }
        Returns: boolean
      }
      grant_store_trial_credits: {
        Args: {
          _credits: number
          _org_id: string
          _period_end: string
          _transaction_id: string
        }
        Returns: string
      }
      hand_over_org: {
        Args: {
          p_from: string
          p_from_role: string
          p_org: string
          p_to: string
        }
        Returns: undefined
      }
      hook_before_user_created: { Args: { event: Json }; Returns: Json }
      lock_org_credits: { Args: { _org_id: string }; Returns: undefined }
      machine_spendable: { Args: { _org_id: string }; Returns: number }
      mark_ai_forwarded: { Args: { _request_id: string }; Returns: boolean }
      monthly_credits_ends_at: { Args: { _org_id: string }; Returns: string }
      monthly_credits_left: { Args: { _org_id: string }; Returns: number }
      motion_revision_writer: {
        Args: { p_actor_id: string; p_node_id: string; p_org_id: string }
        Returns: undefined
      }
      org_credit_balance: { Args: { _org_id: string }; Returns: number }
      org_credit_buckets: {
        Args: { _org_id: string }
        Returns: {
          ai_used: number
          extra: number
          machine_used: number
          monthly: number
          monthly_ends_at: string
          monthly_total: number
        }[]
      }
      org_trial_state: {
        Args: { _org_id: string }
        Returns: {
          credits_left: number
          ends_at: string
          paid: boolean
        }[]
      }
      org_usage_by_person: {
        Args: { _org_id: string; _since: string }
        Returns: {
          kind: string
          millicredits: number
          person: string
          project: string
        }[]
      }
      project_has_shares: { Args: { p_project_id: string }; Returns: boolean }
      project_has_uncensored_outputs: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      project_is_uncensored: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      record_ai_progress: {
        Args: { _millicredits: number; _request_id: string }
        Returns: undefined
      }
      record_paid_seats: {
        Args: { p_org_id: string; p_seats: number; p_until: string }
        Returns: undefined
      }
      release_ai_credits: { Args: { _request_id: string }; Returns: boolean }
      release_seat_sync: { Args: { p_org_id: string }; Returns: undefined }
      reserve_ai_credits: {
        Args: {
          _model: string
          _org_id: string
          _org_per_day: number
          _org_per_minute: number
          _request_id: string
          _reserve: number
          _user_id: string
          _user_per_day: number
          _user_per_minute: number
        }
        Returns: {
          outcome: string
          reserved: number
        }[]
      }
      revoke_monthly_credits: {
        Args: { _invoice_id: string; _paid: number; _refunded: number }
        Returns: number
      }
      settle_ai_credits: {
        Args: { _millicredits: number; _request_id: string }
        Returns: number
      }
      storage_write_allowed: {
        Args: { bucket: string; object_name: string }
        Returns: boolean
      }
      take_mobile_session_code: {
        Args: { p_hash: string }
        Returns: {
          expires_at: string
          org_id: string
          target: string
          user_id: string
        }[]
      }
      touch_last_edited: {
        Args: { p_canvas_id: string; p_project_id: string }
        Returns: undefined
      }
      transfer_org_ownership: {
        Args: { p_org: string; p_to: string }
        Returns: undefined
      }
      trial_credits_ends_at: { Args: { _org_id: string }; Returns: string }
      trial_credits_left: { Args: { _org_id: string }; Returns: number }
      uncensored_switch_refusal: {
        Args: { p_org_id: string; p_user_id: string }
        Returns: string
      }
      voice_owned_elsewhere: {
        Args: { p_org: string; p_voice: string }
        Returns: boolean
      }
    }
    Enums: {
      project_mode: "standard" | "uncensored"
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
    Enums: {
      project_mode: ["standard", "uncensored"],
    },
  },
} as const
