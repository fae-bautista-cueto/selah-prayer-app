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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      bible_verses: {
        Row: {
          book: string
          book_order: number
          book_slug: string
          chapter: number
          created_at: string
          id: string
          testament: string
          text: string
          translation: string
          verse: number
        }
        ComputedFields: never
        Insert: {
          book: string
          book_order: number
          book_slug: string
          chapter: number
          created_at?: string
          id?: string
          testament: string
          text: string
          translation?: string
          verse: number
        }
        Update: {
          book?: string
          book_order?: number
          book_slug?: string
          chapter?: number
          created_at?: string
          id?: string
          testament?: string
          text?: string
          translation?: string
          verse?: number
        }
        Relationships: []
      }
      connect_requests: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          request_id: string | null
          requester_id: string
          status: Database["public"]["Enums"]["connect_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          request_id?: string | null
          requester_id: string
          status?: Database["public"]["Enums"]["connect_status"]
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          request_id?: string | null
          requester_id?: string
          status?: Database["public"]["Enums"]["connect_status"]
        }
        Relationships: []
      }
      countries: {
        Row: {
          code: string
          lat: number
          lng: number
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          lat: number
          lng: number
          name: string
        }
        Update: {
          code?: string
          lat?: number
          lng?: number
          name?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          body: string
          category: string
          created_at: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          category: string
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_draft: boolean
          kind: Database["public"]["Enums"]["journal_kind"]
          mood: string | null
          reference: string | null
          session_id: string | null
          tags: string[]
          title: string | null
          updated_at: string
          user_id: string
          verse_text: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_draft?: boolean
          kind?: Database["public"]["Enums"]["journal_kind"]
          mood?: string | null
          reference?: string | null
          session_id?: string | null
          tags?: string[]
          title?: string | null
          updated_at?: string
          user_id: string
          verse_text?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_draft?: boolean
          kind?: Database["public"]["Enums"]["journal_kind"]
          mood?: string | null
          reference?: string | null
          session_id?: string | null
          tags?: string[]
          title?: string | null
          updated_at?: string
          user_id?: string
          verse_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          connect_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          connect_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          connect_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          created_at: string
          notify_circle_activity: boolean
          notify_encouragement: boolean
          notify_prayer_commitment: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notify_circle_activity?: boolean
          notify_encouragement?: boolean
          notify_prayer_commitment?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          notify_circle_activity?: boolean
          notify_encouragement?: boolean
          notify_prayer_commitment?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      onboarding_profiles: {
        Row: {
          carrying: string[]
          carrying_other: string | null
          created_at: string
          denomination: string | null
          engage: string[]
          intentions: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carrying?: string[]
          carrying_other?: string | null
          created_at?: string
          denomination?: string | null
          engage?: string[]
          intentions?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          carrying?: string[]
          carrying_other?: string | null
          created_at?: string
          denomination?: string | null
          engage?: string[]
          intentions?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      prayer_requests: {
        Row: {
          anonymous: boolean
          category: string | null
          created_at: string
          hidden_by_reports: boolean
          id: string
          lat: number | null
          lng: number | null
          message: string
          pending_review: boolean
          status: Database["public"]["Enums"]["prayer_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anonymous?: boolean
          category?: string | null
          created_at?: string
          hidden_by_reports?: boolean
          id?: string
          lat?: number | null
          lng?: number | null
          message: string
          pending_review?: boolean
          status?: Database["public"]["Enums"]["prayer_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          anonymous?: boolean
          category?: string | null
          created_at?: string
          hidden_by_reports?: boolean
          id?: string
          lat?: number | null
          lng?: number | null
          message?: string
          pending_review?: boolean
          status?: Database["public"]["Enums"]["prayer_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      prayer_responses: {
        Row: {
          approved_at: string | null
          body: string | null
          created_at: string
          id: string
          request_id: string
          responder_id: string
          status: Database["public"]["Enums"]["response_status"]
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          body?: string | null
          created_at?: string
          id?: string
          request_id: string
          responder_id: string
          status?: Database["public"]["Enums"]["response_status"]
        }
        Update: {
          approved_at?: string | null
          body?: string | null
          created_at?: string
          id?: string
          request_id?: string
          responder_id?: string
          status?: Database["public"]["Enums"]["response_status"]
        }
        Relationships: []
      }
      prayers_offered: {
        Row: {
          created_at: string
          id: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          request_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prayers_offered_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "prayer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          id: string
          reason: string | null
          reporter_id: string
          subject_id: string
          subject_owner_id: string | null
          subject_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id: string
          subject_id: string
          subject_owner_id?: string | null
          subject_type: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id?: string
          subject_id?: string
          subject_owner_id?: string | null
          subject_type?: string
        }
        Relationships: []
      }
      scripture_bookmarks: {
        Row: {
          bookmark_id: string
          data: NonNullable<Json>
          saved_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bookmark_id: string
          data: NonNullable<Json>
          saved_at?: string
          user_id: string
        }
        Update: {
          bookmark_id?: string
          data?: NonNullable<Json>
          saved_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          application: string
          category: string | null
          context: string
          created_at: string
          id: string
          input_text: string
          prayer: string
          scripture_ref: string
          scripture_text: string
          understanding: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application: string
          category?: string | null
          context: string
          created_at?: string
          id?: string
          input_text: string
          prayer?: string
          scripture_ref: string
          scripture_text: string
          understanding: string
          user_id: string
        }
        Update: {
          application?: string
          category?: string | null
          context?: string
          created_at?: string
          id?: string
          input_text?: string
          prayer?: string
          scripture_ref?: string
          scripture_text?: string
          understanding?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      users_limited: {
        Row: {
          expires_at: string
          reason: string | null
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          reason?: string | null
          started_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string
          reason?: string | null
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      verse_context: {
        Row: {
          created_at: string
          end_verse_id: string | null
          id: string
          reference: string
          scholarship_note: string | null
          updated_at: string
          verse_id: string
          what_it_means: string
          who_it_was_written_to: string
          who_wrote_it: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_verse_id?: string | null
          id?: string
          reference: string
          scholarship_note?: string | null
          updated_at?: string
          verse_id: string
          what_it_means: string
          who_it_was_written_to: string
          who_wrote_it: string
        }
        Update: {
          created_at?: string
          end_verse_id?: string | null
          id?: string
          reference?: string
          scholarship_note?: string | null
          updated_at?: string
          verse_id?: string
          what_it_means?: string
          who_it_was_written_to?: string
          who_wrote_it?: string
        }
        Relationships: [
          {
            foreignKeyName: "verse_context_end_verse_id_fkey"
            columns: ["end_verse_id"]
            isOneToOne: false
            referencedRelation: "bible_verses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verse_context_verse_id_fkey"
            columns: ["verse_id"]
            isOneToOne: true
            referencedRelation: "bible_verses"
            referencedColumns: ["id"]
          },
        ]
      }
      verse_highlights: {
        Row: {
          color: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
          verse_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
          verse_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
          verse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verse_highlights_verse_id_fkey"
            columns: ["verse_id"]
            isOneToOne: false
            referencedRelation: "bible_verses"
            referencedColumns: ["id"]
          },
        ]
      }
      verses: {
        Row: {
          book_category: string
          created_at: string
          id: string
          reference: string
          tags: string[]
          text: string
          why_applies: string | null
        }
        ComputedFields: never
        Insert: {
          book_category: string
          created_at?: string
          id?: string
          reference: string
          tags?: string[]
          text: string
          why_applies?: string | null
        }
        Update: {
          book_category?: string
          created_at?: string
          id?: string
          reference?: string
          tags?: string[]
          text?: string
          why_applies?: string | null
        }
        Relationships: []
      }
      verses_saved: {
        Row: {
          created_at: string
          id: string
          reference: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reference: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reference?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_circle_member: {
        Args: { _circle_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      circle_role: "owner" | "member"
      connect_status: "pending" | "accepted" | "declined"
      journal_kind: "reflection" | "saved_verse" | "answered_prayer" | "prayer"
      prayer_status: "open" | "answered" | "removed"
      response_status: "pending" | "approved" | "declined"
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
      app_role: ["admin", "user"],
      circle_role: ["owner", "member"],
      connect_status: ["pending", "accepted", "declined"],
      journal_kind: ["reflection", "saved_verse", "answered_prayer", "prayer"],
      prayer_status: ["open", "answered", "removed"],
      response_status: ["pending", "approved", "declined"],
    },
  },
} as const
