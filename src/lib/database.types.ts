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
          note: string | null
          org_id: string
          social_account_id: string | null
          source: string
          store_event_id: string | null
          stripe_checkout_id: string | null
          stripe_event_id: string | null
          stripe_invoice_id: string | null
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
          note?: string | null
          org_id: string
          social_account_id?: string | null
          source: string
          store_event_id?: string | null
          stripe_checkout_id?: string | null
          stripe_event_id?: string | null
          stripe_invoice_id?: string | null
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
          note?: string | null
          org_id?: string
          social_account_id?: string | null
          source?: string
          store_event_id?: string | null
          stripe_checkout_id?: string | null
          stripe_event_id?: string | null
          stripe_invoice_id?: string | null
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
          avatar_upload_url: string | null
          avatar_url: string | null
          campaign_template_at: string | null
          created_at: string
          email: string
          first_name: string | null
          id: string
          last_name: string | null
          name: string | null
          onboarding_seen_at: string | null
          onboarding_status: string | null
          signup_campaign: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_org_id?: string | null
          agent_memory?: string | null
          agent_memory_updated_at?: string | null
          avatar_upload_url?: string | null
          avatar_url?: string | null
          campaign_template_at?: string | null
          created_at?: string
          email: string
          first_name?: string | null
          id: string
          last_name?: string | null
          name?: string | null
          onboarding_seen_at?: string | null
          onboarding_status?: string | null
          signup_campaign?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Update: {
          active_org_id?: string | null
          agent_memory?: string | null
          agent_memory_updated_at?: string | null
          avatar_upload_url?: string | null
          avatar_url?: string | null
          campaign_template_at?: string | null
          created_at?: string
          email?: string
          first_name?: string | null
          id?: string
          last_name?: string | null
          name?: string | null
          onboarding_seen_at?: string | null
          onboarding_status?: string | null
          signup_campaign?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Relationships: [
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
          repo?: string | null
        }
        Relationships: [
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
          category: string | null
          chat_count: number | null
          choice: string | null
          ci: boolean | null
          city: string | null
          container: boolean | null
          control: string | null
          country: string | null
          created_at: string
          device: string
          diff_count: number | null
          duration_ms: number | null
          edit_count: number | null
          edit_kind: string | null
          editor: string
          error_class: string | null
          event: string
          ext_version: string
          file_ext: string | null
          files_count: number | null
          framework: string | null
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
          os: string
          outcome: string | null
          prop_category: string | null
          prop_count: number | null
          region: string | null
          session_id: string
          signed_in: boolean | null
          source: string | null
          state: string | null
          step: string | null
          styling: string | null
          target: string | null
          tier: string | null
          tool: string | null
          tool_count: number | null
          tty: boolean | null
          variant: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          agent?: string | null
          arch: string
          area?: string | null
          breakpoint?: string | null
          category?: string | null
          chat_count?: number | null
          choice?: string | null
          ci?: boolean | null
          city?: string | null
          container?: boolean | null
          control?: string | null
          country?: string | null
          created_at?: string
          device: string
          diff_count?: number | null
          duration_ms?: number | null
          edit_count?: number | null
          edit_kind?: string | null
          editor: string
          error_class?: string | null
          event: string
          ext_version: string
          file_ext?: string | null
          files_count?: number | null
          framework?: string | null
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
          os: string
          outcome?: string | null
          prop_category?: string | null
          prop_count?: number | null
          region?: string | null
          session_id: string
          signed_in?: boolean | null
          source?: string | null
          state?: string | null
          step?: string | null
          styling?: string | null
          target?: string | null
          tier?: string | null
          tool?: string | null
          tool_count?: number | null
          tty?: boolean | null
          variant?: string | null
        }
        Update: {
          action?: string | null
          agent?: string | null
          arch?: string
          area?: string | null
          breakpoint?: string | null
          category?: string | null
          chat_count?: number | null
          choice?: string | null
          ci?: boolean | null
          city?: string | null
          container?: boolean | null
          control?: string | null
          country?: string | null
          created_at?: string
          device?: string
          diff_count?: number | null
          duration_ms?: number | null
          edit_count?: number | null
          edit_kind?: string | null
          editor?: string
          error_class?: string | null
          event?: string
          ext_version?: string
          file_ext?: string | null
          files_count?: number | null
          framework?: string | null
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
          os?: string
          outcome?: string | null
          prop_category?: string | null
          prop_count?: number | null
          region?: string | null
          session_id?: string
          signed_in?: boolean | null
          source?: string | null
          state?: string | null
          step?: string | null
          styling?: string | null
          target?: string | null
          tier?: string | null
          tool?: string | null
          tool_count?: number | null
          tty?: boolean | null
          variant?: string | null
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
      admin_signups_weekly: {
        Args: Record<PropertyKey, never>
        Returns: {
          blocked: number
          confirmed: number
          total: number
          week: string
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
      auth_editor_org_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      auth_org_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      auth_project_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      billing_grants_ready: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      claim_seat_sync: {
        Args: { p_ms: number; p_org_id: string }
        Returns: boolean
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
      credit_release: {
        Args: { _key: string; _org_id: string }
        Returns: number
      }
      credit_release_stale: { Args: { _older_than: string }; Returns: number }
      credits_from_price_id: { Args: { price_id: string }; Returns: number }
      delete_account: { Args: { p_user: string }; Returns: Json }
      embed_node_writable: { Args: { object_name: string }; Returns: boolean }
      feega_credits: { Args: { _value: string }; Returns: number }
      feega_line_is_proration: { Args: { _line: Json }; Returns: boolean }
      feega_line_price: { Args: { _line: Json }; Returns: string }
      feega_line_quantity: { Args: { _line: Json }; Returns: number }
      feega_org_from_metadata: { Args: { _metadata: Json }; Returns: string }
      feega_price_unit_amount: { Args: { price_id: string }; Returns: number }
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
      motion_revision_writer: {
        Args: { p_actor_id: string; p_node_id: string; p_org_id: string }
        Returns: undefined
      }
      org_credit_balance: { Args: { _org_id: string }; Returns: number }
      project_has_shares: { Args: { p_project_id: string }; Returns: boolean }
      project_has_uncensored_outputs: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      project_is_uncensored: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      record_paid_seats: {
        Args: { p_org_id: string; p_seats: number; p_until: string }
        Returns: undefined
      }
      release_seat_sync: { Args: { p_org_id: string }; Returns: undefined }
      storage_write_allowed: {
        Args: { bucket: string; object_name: string }
        Returns: boolean
      }
      touch_last_edited: {
        Args: { p_canvas_id: string; p_project_id: string }
        Returns: undefined
      }
      transfer_org_ownership: {
        Args: { p_org: string; p_to: string }
        Returns: undefined
      }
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
