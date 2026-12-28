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
      topics: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subtopics: {
        Row: {
          id: string;
          topic_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          topic_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          topic_id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subtopics_topic_id_fkey';
            columns: ['topic_id'];
            isOneToOne: false;
            referencedRelation: 'topics';
            referencedColumns: ['id'];
          }
        ];
      };
      questions: {
        Row: {
          id: string;
          topic_id: string;
          subtopic_id: string | null;
          question_text: string;
          question_image_url: string | null;
          option_a: string;
          option_b: string;
          option_c: string;
          option_d: string;
          option_a_image_url: string | null;
          option_b_image_url: string | null;
          option_c_image_url: string | null;
          option_d_image_url: string | null;
          correct_answer: 'A' | 'B' | 'C' | 'D';
          solution_text: string | null;
          solution_image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          topic_id: string;
          subtopic_id?: string | null;
          question_text?: string;
          question_image_url?: string | null;
          option_a?: string;
          option_b?: string;
          option_c?: string;
          option_d?: string;
          option_a_image_url?: string | null;
          option_b_image_url?: string | null;
          option_c_image_url?: string | null;
          option_d_image_url?: string | null;
          correct_answer: 'A' | 'B' | 'C' | 'D';
          solution_text?: string | null;
          solution_image_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          topic_id?: string;
          subtopic_id?: string | null;
          question_text?: string;
          question_image_url?: string | null;
          option_a?: string;
          option_b?: string;
          option_c?: string;
          option_d?: string;
          option_a_image_url?: string | null;
          option_b_image_url?: string | null;
          option_c_image_url?: string | null;
          option_d_image_url?: string | null;
          correct_answer?: 'A' | 'B' | 'C' | 'D';
          solution_text?: string | null;
          solution_image_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'questions_topic_id_fkey';
            columns: ['topic_id'];
            isOneToOne: false;
            referencedRelation: 'topics';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'questions_subtopic_id_fkey';
            columns: ['subtopic_id'];
            isOneToOne: false;
            referencedRelation: 'subtopics';
            referencedColumns: ['id'];
          }
        ];
      };
      test_attempts: {
        Row: {
          id: string;
          topic_id: string;
          subtopic_id: string | null;
          total_questions: number;
          correct_answers: number;
          incorrect_answers: number;
          unattempted: number;
          accuracy: number;
          total_marks: number;
          max_marks: number;
          time_taken_seconds: number;
          duration_allocated_seconds: number | null;
          shuffled_questions: boolean;
          shuffled_options: boolean;
          timed_out: boolean;
          started_at: string;
          completed_at: string;
        };
        Insert: {
          id?: string;
          topic_id: string;
          subtopic_id?: string | null;
          total_questions: number;
          correct_answers?: number;
          incorrect_answers?: number;
          unattempted?: number;
          accuracy?: number;
          total_marks?: number;
          max_marks?: number;
          time_taken_seconds?: number;
          duration_allocated_seconds?: number | null;
          shuffled_questions?: boolean;
          shuffled_options?: boolean;
          timed_out?: boolean;
          started_at?: string;
          completed_at?: string;
        };
        Update: {
          id?: string;
          topic_id?: string;
          subtopic_id?: string | null;
          total_questions?: number;
          correct_answers?: number;
          incorrect_answers?: number;
          unattempted?: number;
          accuracy?: number;
          total_marks?: number;
          max_marks?: number;
          time_taken_seconds?: number;
          duration_allocated_seconds?: number | null;
          shuffled_questions?: boolean;
          shuffled_options?: boolean;
          timed_out?: boolean;
          started_at?: string;
          completed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'test_attempts_topic_id_fkey';
            columns: ['topic_id'];
            isOneToOne: false;
            referencedRelation: 'topics';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'test_attempts_subtopic_id_fkey';
            columns: ['subtopic_id'];
            isOneToOne: false;
            referencedRelation: 'subtopics';
            referencedColumns: ['id'];
          }
        ];
      };
      test_attempt_answers: {
        Row: {
          id: string;
          attempt_id: string;
          question_id: string;
          question_order: number;
          option_order: Json;
          selected_answer: 'A' | 'B' | 'C' | 'D' | null;
          correct_answer: 'A' | 'B' | 'C' | 'D';
          is_correct: boolean;
          is_marked_for_review: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          question_id: string;
          question_order?: number;
          option_order?: Json;
          selected_answer?: 'A' | 'B' | 'C' | 'D' | null;
          correct_answer: 'A' | 'B' | 'C' | 'D';
          is_correct?: boolean;
          is_marked_for_review?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          attempt_id?: string;
          question_id?: string;
          question_order?: number;
          option_order?: Json;
          selected_answer?: 'A' | 'B' | 'C' | 'D' | null;
          correct_answer?: 'A' | 'B' | 'C' | 'D';
          is_correct?: boolean;
          is_marked_for_review?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'test_attempt_answers_attempt_id_fkey';
            columns: ['attempt_id'];
            isOneToOne: false;
            referencedRelation: 'test_attempts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'test_attempt_answers_question_id_fkey';
            columns: ['question_id'];
            isOneToOne: false;
            referencedRelation: 'questions';
            referencedColumns: ['id'];
          }
        ];
      };
    };
    Views: {
      questions_public_view: {
        Row: {
          id: string;
          topic_id: string;
          subtopic_id: string | null;
          question_text: string;
          question_image_url: string | null;
          option_a: string;
          option_b: string;
          option_c: string;
          option_d: string;
          option_a_image_url: string | null;
          option_b_image_url: string | null;
          option_c_image_url: string | null;
          option_d_image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
