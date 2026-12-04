
export type Company = {
  id: string;
  name: string;
  sector: string;
  latitude: number;
  longitude: number;
  created_at: string;
};

export type Material = {
  id: string;
  company_id: string;
  name: string;
  category: string;
  weight_kg: number;
  status: "available" | "matched";
  created_at: string;
};

export type Match = {
  id: string;
  material_id: string;
  generator_company_id: string;
  buyer_company_id: string;
  distance_km: number | null;
  carbon_saved_estimate_kg: number | null;
  created_at: string;
};

type Insert<T, RequiredKeys extends keyof T> =
  Pick<T, RequiredKeys> & Partial<Omit<T, RequiredKeys>>;

type Update<T> = Partial<T>;

export type Database = {
  public: {
    Tables: {
      companies: {
        Row: Company;
        Insert: Insert<Company, "name" | "sector" | "latitude" | "longitude">;
        Update: Update<Company>;
        Relationships: [];
      };
      materials: {
        Row: Material;
        Insert: Insert<Material, "company_id" | "name" | "category" | "weight_kg">;
        Update: Update<Material>;
        Relationships: [];
      };
      matches: {
        Row: Match;
        Insert: Insert<Match, "material_id" | "generator_company_id" | "buyer_company_id">;
        Update: Update<Match>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
