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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          id: boolean
          payments_mode: string
          updated_at: string
        }
        Insert: {
          id?: boolean
          payments_mode?: string
          updated_at?: string
        }
        Update: {
          id?: boolean
          payments_mode?: string
          updated_at?: string
        }
        Relationships: []
      }
      claims: {
        Row: {
          accepted_at: string | null
          buyer_completed_at: string | null
          buyer_failed_at: string | null
          buyer_id: string
          cancelled_at: string | null
          completed_at: string | null
          held_at: string | null
          id: string
          offer_id: string
          order_note: string
          payment_intent_id: string | null
          requested_at: string
          seller_completed_at: string | null
          seller_failed_at: string | null
          status: string
        }
        Insert: {
          accepted_at?: string | null
          buyer_completed_at?: string | null
          buyer_failed_at?: string | null
          buyer_id: string
          cancelled_at?: string | null
          completed_at?: string | null
          held_at?: string | null
          id?: string
          offer_id: string
          order_note?: string
          payment_intent_id?: string | null
          requested_at?: string
          seller_completed_at?: string | null
          seller_failed_at?: string | null
          status?: string
        }
        Update: {
          accepted_at?: string | null
          buyer_completed_at?: string | null
          buyer_failed_at?: string | null
          buyer_id?: string
          cancelled_at?: string | null
          completed_at?: string | null
          held_at?: string | null
          id?: string
          offer_id?: string
          order_note?: string
          payment_intent_id?: string | null
          requested_at?: string
          seller_completed_at?: string | null
          seller_failed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          location: string
          meeting_spot: string
          price_cents: number
          seller_id: string
          seller_name: string
          starts_at: string
          status: string
        }
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          location: string
          meeting_spot: string
          price_cents: number
          seller_id: string
          seller_name: string
          starts_at: string
          status?: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          location?: string
          meeting_spot?: string
          price_cents?: number
          seller_id?: string
          seller_name?: string
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          display_name: string
          id: string
          phone: string | null
        }
        Insert: {
          display_name: string
          id: string
          phone?: string | null
        }
        Update: {
          display_name?: string
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      seller_accounts: {
        Row: {
          payouts_ready: boolean
          stripe_account_id: string | null
          user_id: string
        }
        Insert: {
          payouts_ready?: boolean
          stripe_account_id?: string | null
          user_id: string
        }
        Update: {
          payouts_ready?: boolean
          stripe_account_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          claim_id: string | null
          id: number
          offer_id: string
          status: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          claim_id?: string | null
          id?: never
          offer_id: string
          status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          claim_id?: string | null
          id?: never
          offer_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_history_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_history_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          role: string
          user_id: string
        }
        Insert: {
          role: string
          user_id: string
        }
        Update: {
          role?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_claim: { Args: { _claim: string }; Returns: undefined }
      admin_metrics: { Args: never; Returns: Json }
      admin_resolve_claim: {
        Args: { _claim: string; _outcome: string }
        Returns: undefined
      }
      confirm_handoff: {
        Args: { _claim: string; _happened: boolean }
        Returns: string
      }
      decline_claim: { Args: { _claim: string }; Returns: undefined }
      handoff_contacts: {
        Args: { _claim: string }
        Returns: {
          first_name: string
          party: string
          phone: string
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      is_claim_party: { Args: { _claim: string }; Returns: boolean }
      is_offer_buyer: { Args: { _offer: string }; Returns: boolean }
      payments_mode: { Args: never; Returns: string }
      request_claim: {
        Args: { _note: string; _offer: string }
        Returns: string
      }
      seller_cancel_claim: { Args: { _claim: string }; Returns: undefined }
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
