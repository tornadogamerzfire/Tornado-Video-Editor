// ===========================================================================
// Tornado Video Editor — Supabase Database Types
// ===========================================================================
// Canonical source: supabase/migrations/001_initial.sql (+ 002 security
// hardening). Regenerate the per-application copies with
// tools/sync-db-types.cmd after schema changes.
//
// These types mirror the public schema used by the Data API. They include only
// the columns exposed to clients; server-only columns (ciphertext etc.) are
// modeled but never returned in full to clients.
// ===========================================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string | null;
          full_name: string | null;
          avatar_url: string | null;
          suspended: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email?: string | null;
          full_name?: string | null;
          avatar_url?: string | null;
          suspended?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string | null;
          full_name?: string | null;
          avatar_url?: string | null;
          suspended?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      user_api_keys: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          encrypted_key: string;
          iv_b64: string;
          key_prefix: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider?: string;
          encrypted_key: string;
          iv_b64: string;
          key_prefix?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider?: string;
          encrypted_key?: string;
          iv_b64?: string;
          key_prefix?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_api_keys_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ai_model_configs: {
        Row: {
          id: string;
          name: string;
          model_id: string;
          capability: 'text' | 'tts';
          thinking: boolean;
          credit_cost: number;
          enabled: boolean;
          fallback_model_id: string | null;
          version: number;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          model_id: string;
          capability?: 'text' | 'tts';
          thinking?: boolean;
          credit_cost?: number;
          enabled?: boolean;
          fallback_model_id?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          model_id?: string;
          capability?: 'text' | 'tts';
          thinking?: boolean;
          credit_cost?: number;
          enabled?: boolean;
          fallback_model_id?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_model_configs_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_devices: {
        Row: {
          id: string;
          user_id: string;
          platform: string;
          app_version: string | null;
          device_id: string | null;
          installed_at: string;
          last_seen_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          platform: string;
          app_version?: string | null;
          device_id?: string | null;
          installed_at?: string;
          last_seen_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          platform?: string;
          app_version?: string | null;
          device_id?: string | null;
          installed_at?: string;
          last_seen_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'user_devices_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      credit_accounts: {
        Row: {
          id: string;
          user_id: string;
          balance: number;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          balance?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          balance?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'credit_accounts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      credit_transactions: {
        Row: {
          id: string;
          user_id: string;
          type: 'ai_request' | 'voiceover' | 'reward_ad' | 'admin_grant' | 'refund';
          amount: number;
          balance_after: number;
          idempotency_key: string | null;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: 'ai_request' | 'voiceover' | 'reward_ad' | 'admin_grant' | 'refund';
          amount: number;
          balance_after: number;
          idempotency_key?: string | null;
          description?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: 'ai_request' | 'voiceover' | 'reward_ad' | 'admin_grant' | 'refund';
          amount?: number;
          balance_after?: number;
          idempotency_key?: string | null;
          description?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'credit_transactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ai_usage_events: {
        Row: {
          id: string;
          user_id: string;
          model_id: string;
          capability: string;
          success: boolean;
          credits_charged: number;
          error_code: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          model_id: string;
          capability: string;
          success: boolean;
          credits_charged?: number;
          error_code?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          model_id?: string;
          capability?: string;
          success?: boolean;
          credits_charged?: number;
          error_code?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_usage_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      app_releases: {
        Row: {
          id: string;
          platform: 'android';
          version: string;
          status: 'draft' | 'staged' | 'published' | 'paused' | 'superseded';
          release_notes: string | null;
          download_url: string | null;
          file_size_bytes: number | null;
          checksum_sha256: string | null;
          min_supported_version: string | null;
          created_at: string;
          updated_at: string;
          published_at: string | null;
        };
        Insert: {
          id?: string;
          platform: 'android';
          version: string;
          status?: 'draft' | 'staged' | 'published' | 'paused' | 'superseded';
          release_notes?: string | null;
          download_url?: string | null;
          file_size_bytes?: number | null;
          checksum_sha256?: string | null;
          min_supported_version?: string | null;
          created_at?: string;
          updated_at?: string;
          published_at?: string | null;
        };
        Update: {
          id?: string;
          platform?: 'android';
          version?: string;
          status?: 'draft' | 'staged' | 'published' | 'paused' | 'superseded';
          release_notes?: string | null;
          download_url?: string | null;
          file_size_bytes?: number | null;
          checksum_sha256?: string | null;
          min_supported_version?: string | null;
          created_at?: string;
          updated_at?: string;
          published_at?: string | null;
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          id: string;
          title: string;
          message: string;
          target_platform: 'android' | 'all' | null;
          related_release: string | null;
          published_at: string;
          updated_at: string;
          expires_at: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          message: string;
          target_platform?: 'android' | 'all' | null;
          related_release?: string | null;
          published_at?: string;
          updated_at?: string;
          expires_at?: string | null;
        };
        Update: {
          id?: string;
          title?: string;
          message?: string;
          target_platform?: 'android' | 'all' | null;
          related_release?: string | null;
          published_at?: string;
          updated_at?: string;
          expires_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'announcements_related_release_fkey';
            columns: ['related_release'];
            isOneToOne: false;
            referencedRelation: 'app_releases';
            referencedColumns: ['id'];
          },
        ];
      };
      announcement_receipts: {
        Row: {
          id: string;
          announcement_id: string;
          user_id: string;
          read_at: string | null;
        };
        Insert: {
          id?: string;
          announcement_id: string;
          user_id: string;
          read_at?: string | null;
        };
        Update: {
          id?: string;
          announcement_id?: string;
          user_id?: string;
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'announcement_receipts_announcement_id_fkey';
            columns: ['announcement_id'];
            isOneToOne: false;
            referencedRelation: 'announcements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'announcement_receipts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_roles: {
        Row: {
          id: string;
          user_id: string;
          role: 'admin' | 'super_admin';
          granted_at: string;
          granted_by: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          role?: 'admin' | 'super_admin';
          granted_at?: string;
          granted_by?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: 'admin' | 'super_admin';
          granted_at?: string;
          granted_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_roles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'admin_roles_granted_by_fkey';
            columns: ['granted_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      rewarded_ad_attempts: {
        Row: {
          id: string;
          user_id: string;
          attempt_key: string;
          status: 'pending' | 'verified' | 'expired' | 'rejected';
          ad_unit_id: string | null;
          ssv_transaction_id: string | null;
          reward_amount: number;
          reward_item: string;
          created_at: string;
          expires_at: string;
          verified_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          attempt_key: string;
          status?: 'pending' | 'verified' | 'expired' | 'rejected';
          ad_unit_id?: string | null;
          ssv_transaction_id?: string | null;
          reward_amount?: number;
          reward_item?: string;
          created_at?: string;
          expires_at?: string;
          verified_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          attempt_key?: string;
          status?: 'pending' | 'verified' | 'expired' | 'rejected';
          ad_unit_id?: string | null;
          ssv_transaction_id?: string | null;
          reward_amount?: number;
          reward_item?: string;
          created_at?: string;
          expires_at?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'rewarded_ad_attempts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          id: string;
          admin_user_id: string | null;
          action: string;
          target_table: string | null;
          target_id: string | null;
          before_value: Json | null;
          after_value: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_user_id?: string | null;
          action: string;
          target_table?: string | null;
          target_id?: string | null;
          before_value?: Json | null;
          after_value?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          admin_user_id?: string | null;
          action?: string;
          target_table?: string | null;
          target_id?: string | null;
          before_value?: Json | null;
          after_value?: Json | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_audit_logs_admin_user_id_fkey';
            columns: ['admin_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      apply_credit_transaction: {
        Args: {
          p_user_id: string;
          p_amount: number;
          p_type: 'ai_request' | 'voiceover' | 'reward_ad' | 'admin_grant' | 'refund';
          p_idempotency_key: string;
          p_description?: string | null;
        };
        Returns: Json;
      };
      apply_rewarded_ad_credit: {
        Args: {
          p_user_id: string;
          p_amount: number;
          p_idempotency_key: string;
          p_description?: string | null;
          p_max_ads_per_day?: number;
          p_max_ad_credits_per_day?: number;
          p_timezone?: string;
        };
        Returns: Json;
      };
      handle_new_auth_user: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      is_admin_user: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update'];
export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T];
