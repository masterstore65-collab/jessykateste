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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      bairros: {
        Row: {
          ativo: boolean
          cidade: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          cidade?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cidade?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      configuracoes: {
        Row: {
          chave: string
          descricao: string | null
          id: string
          updated_at: string
          updated_by: string | null
          valor: string | null
        }
        Insert: {
          chave: string
          descricao?: string | null
          id?: string
          updated_at?: string
          updated_by?: string | null
          valor?: string | null
        }
        Update: {
          chave?: string
          descricao?: string | null
          id?: string
          updated_at?: string
          updated_by?: string | null
          valor?: string | null
        }
        Relationships: []
      }
      controle_material: {
        Row: {
          bairro_id: string
          created_at: string
          created_by: string | null
          data: string
          encarregada_id: string | null
          id: string
          lote_id: string | null
          motorista_id: string | null
          observacoes: string | null
          quantidade_entregue: number
          quantidade_recolhida: number
          updated_at: string
        }
        Insert: {
          bairro_id: string
          created_at?: string
          created_by?: string | null
          data?: string
          encarregada_id?: string | null
          id?: string
          lote_id?: string | null
          motorista_id?: string | null
          observacoes?: string | null
          quantidade_entregue?: number
          quantidade_recolhida?: number
          updated_at?: string
        }
        Update: {
          bairro_id?: string
          created_at?: string
          created_by?: string | null
          data?: string
          encarregada_id?: string | null
          id?: string
          lote_id?: string | null
          motorista_id?: string | null
          observacoes?: string | null
          quantidade_entregue?: number
          quantidade_recolhida?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "controle_material_bairro_id_fkey"
            columns: ["bairro_id"]
            isOneToOne: false
            referencedRelation: "bairros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "controle_material_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
        ]
      }
      equipes: {
        Row: {
          created_at: string
          encarregada_id: string | null
          id: string
          membro_id: string
        }
        Insert: {
          created_at?: string
          encarregada_id?: string | null
          id?: string
          membro_id: string
        }
        Update: {
          created_at?: string
          encarregada_id?: string | null
          id?: string
          membro_id?: string
        }
        Relationships: []
      }
      historico_alteracoes: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          campo: string
          id: string
          registro_id: string
          tabela: string
          valor_anterior: string | null
          valor_novo: string | null
        }
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          campo: string
          id?: string
          registro_id: string
          tabela: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          campo?: string
          id?: string
          registro_id?: string
          tabela?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: []
      }
      lotes: {
        Row: {
          ano: number
          created_at: string
          created_by: string | null
          data_criacao: string
          descricao: string | null
          id: string
          numero: number
          semana: number
          status: string
          updated_at: string
        }
        Insert: {
          ano?: number
          created_at?: string
          created_by?: string | null
          data_criacao?: string
          descricao?: string | null
          id?: string
          numero?: number
          semana?: number
          status?: string
          updated_at?: string
        }
        Update: {
          ano?: number
          created_at?: string
          created_by?: string | null
          data_criacao?: string
          descricao?: string | null
          id?: string
          numero?: number
          semana?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      modelos_avental: {
        Row: {
          ativo: boolean
          cor: string | null
          created_at: string
          descricao: string | null
          gramatura: number | null
          id: string
          nome: string
          pecas_por_fardo: number
          peso_gramas: number | null
          tamanho: string | null
          tipo_manga: string | null
          updated_at: string
          valor_costura: number
          valor_costura_encarregada: number
          valor_dobra: number
          valor_dobra_encarregada: number
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          created_at?: string
          descricao?: string | null
          gramatura?: number | null
          id?: string
          nome: string
          peso_gramas?: number | null
          tamanho?: string | null
          tipo_manga?: string | null
          updated_at?: string
          valor_costura?: number
          valor_costura_encarregada?: number
          valor_dobra?: number
          valor_dobra_encarregada?: number
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          created_at?: string
          descricao?: string | null
          gramatura?: number | null
          id?: string
          nome?: string
          peso_gramas?: number | null
          tamanho?: string | null
          tipo_manga?: string | null
          updated_at?: string
          valor_costura?: number
          valor_costura_encarregada?: number
          valor_dobra?: number
          valor_dobra_encarregada?: number
        }
        Relationships: []
      }
      pagamentos: {
        Row: {
          created_at: string
          created_by: string | null
          data_pagamento: string | null
          etapa: Database["public"]["Enums"]["production_stage"]
          funcionario_id: string
          id: string
          lote_id: string | null
          observacoes: string | null
          periodo_fim: string
          periodo_inicio: string
          quantidade_total: number
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          valor_total: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          etapa: Database["public"]["Enums"]["production_stage"]
          funcionario_id: string
          id?: string
          lote_id?: string | null
          observacoes?: string | null
          periodo_fim: string
          periodo_inicio: string
          quantidade_total?: number
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          valor_total?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          etapa?: Database["public"]["Enums"]["production_stage"]
          funcionario_id?: string
          id?: string
          lote_id?: string | null
          observacoes?: string | null
          periodo_fim?: string
          periodo_inicio?: string
          quantidade_total?: number
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_material: {
        Row: {
          created_at: string
          descricao: string
          id: string
          observacoes: string | null
          quantidade: number
          respondido_em: string | null
          respondido_por: string | null
          resposta_admin: string | null
          solicitante_id: string
          status: string
          updated_at: string
          urgente: boolean
        }
        Insert: {
          created_at?: string
          descricao: string
          id?: string
          observacoes?: string | null
          quantidade?: number
          respondido_em?: string | null
          respondido_por?: string | null
          resposta_admin?: string | null
          solicitante_id: string
          status?: string
          updated_at?: string
          urgente?: boolean
        }
        Update: {
          created_at?: string
          descricao?: string
          id?: string
          observacoes?: string | null
          quantidade?: number
          respondido_em?: string | null
          respondido_por?: string | null
          resposta_admin?: string | null
          solicitante_id?: string
          status?: string
          updated_at?: string
          urgente?: boolean
        }
        Relationships: []
      }
      perdas: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          etapa: Database["public"]["Enums"]["production_stage"]
          id: string
          modelo_id: string | null
          motivo: Database["public"]["Enums"]["loss_reason"]
          quantidade: number
          responsavel_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          etapa: Database["public"]["Enums"]["production_stage"]
          id?: string
          modelo_id?: string | null
          motivo: Database["public"]["Enums"]["loss_reason"]
          quantidade: number
          responsavel_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          etapa?: Database["public"]["Enums"]["production_stage"]
          id?: string
          modelo_id?: string | null
          motivo?: Database["public"]["Enums"]["loss_reason"]
          quantidade?: number
          responsavel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perdas_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_avental"
            referencedColumns: ["id"]
          },
        ]
      }
      producao_costura: {
        Row: {
          costureira_id: string
          created_at: string
          created_by: string | null
          data: string
          id: string
          lote_id: string | null
          modelo_id: string
          observacoes: string | null
          quantidade: number
          updated_at: string
        }
        Insert: {
          costureira_id: string
          created_at?: string
          created_by?: string | null
          data?: string
          id?: string
          lote_id?: string | null
          modelo_id: string
          observacoes?: string | null
          quantidade: number
          updated_at?: string
        }
        Update: {
          costureira_id?: string
          created_at?: string
          created_by?: string | null
          data?: string
          id?: string
          lote_id?: string | null
          modelo_id?: string
          observacoes?: string | null
          quantidade?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producao_costura_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_costura_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_avental"
            referencedColumns: ["id"]
          },
        ]
      }
      producao_dobra: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          funcionaria_id: string
          id: string
          lote_id: string | null
          modelo_id: string
          observacoes: string | null
          quantidade: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          funcionaria_id: string
          id?: string
          lote_id?: string | null
          modelo_id: string
          observacoes?: string | null
          quantidade: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          funcionaria_id?: string
          id?: string
          lote_id?: string | null
          modelo_id?: string
          observacoes?: string | null
          quantidade?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producao_dobra_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_dobra_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_avental"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bairro_id: string | null
          codigo: string | null
          created_at: string
          endereco: string | null
          id: string
          nome: string
          pix_chave: string | null
          telefone: string | null
          updated_at: string
        }
        Insert: {
          bairro_id?: string | null
          codigo?: string | null
          created_at?: string
          endereco?: string | null
          id: string
          nome: string
          pix_chave?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          bairro_id?: string | null
          codigo?: string | null
          created_at?: string
          endereco?: string | null
          id?: string
          nome?: string
          pix_chave?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_bairro_id_fkey"
            columns: ["bairro_id"]
            isOneToOne: false
            referencedRelation: "bairros"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["user_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      loss_reason:
        | "defeito_tecido"
        | "erro_costura"
        | "erro_corte"
        | "danificado_transporte"
        | "extravio"
        | "erro_dobra"
        | "outro_aprovado"
      payment_status: "pendente" | "pago"
      production_stage: "costura" | "dobra"
      user_role:
        | "admin"
        | "encarregada"
        | "costureira"
        | "funcionaria_dobra"
        | "motorista"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      loss_reason: [
        "defeito_tecido",
        "erro_costura",
        "erro_corte",
        "danificado_transporte",
        "extravio",
        "erro_dobra",
        "outro_aprovado",
      ],
      payment_status: ["pendente", "pago"],
      production_stage: ["costura", "dobra"],
      user_role: [
        "admin",
        "encarregada",
        "costureira",
        "funcionaria_dobra",
        "motorista",
      ],
    },
  },
} as const
