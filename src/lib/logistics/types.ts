export type DistanceMethod = "road_osrm" | "straight_line";
export type ScenarioType =
  | "baseline"
  | "closer_supplier"
  | "consolidation"
  | "lower_emission_vehicle"
  | "route_optimization";
export type ScenarioScope = "single" | "combined";
export type LocationPrecision = "address" | "city_centroid" | "manual_coordinates";

export type EmissionFactor = {
  id: string;
  name: string;
  vehicle_type: string;
  operation: string;
  factor_kg_co2e_per_tkm: number;
  source_name: string;
  source_url: string | null;
  methodology: string;
  reference_year: number | null;
  scope_boundary: string | null;
  is_global: boolean;
};

export type LocationInput = {
  city?: string | null;
  state?: string | null;
  address?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type ResolvedPoint = {
  label: string;
  lat: number;
  lon: number;
  precision: LocationPrecision;
  source: string;
};

export type ScenarioResult = {
  id?: string;
  scenario_type: ScenarioType;
  title: string;
  scope: ScenarioScope;
  valid: boolean;
  invalid_reason: string | null;
  distance_km: number | null;
  mass_kg: number;
  factor_kg_co2e_per_tkm: number | null;
  emissions_kg_co2e: number | null;
  baseline_emissions_kg_co2e: number | null;
  delta_kg_co2e: number | null;
  reduction_pct: number | null;
  distance_method: DistanceMethod | null;
  assumptions: string[];
  details: Record<string, unknown>;
};

export type Suggestion = {
  id: string;
  kind: "quantified" | "qualitative" | "data_needed";
  title: string;
  description: string;
  scenario_type?: ScenarioType;
  potential_kg_co2e?: number;
};

export type EstimateRow = {
  id: string;
  interest_id: string;
  material_id: string;
  buyer_company_id: string;
  seller_company_id: string;
  material_name: string | null;
  material_category: string | null;
  mass_kg: number;
  distance_km: number;
  distance_method: DistanceMethod;
  routing_provider: string | null;
  origin_label: string;
  destination_label: string;
  origin_precision: LocationPrecision;
  destination_precision: LocationPrecision;
  emission_factor_id: string | null;
  vehicle_type: string;
  factor_kg_co2e_per_tkm: number;
  factor_source_name: string;
  factor_methodology: string;
  factor_reference_year: number | null;
  emissions_kg_co2e: number;
  assumptions: string[];
  suggestions: Suggestion[];
  warnings: string[];
  created_at: string;
};

export type SimulationResponse = {
  estimate: EstimateRow;
  scenarios: ScenarioResult[];
  suggestions: Suggestion[];
  warnings: string[];
};

export type EnvironmentSummary = {
  estimates_count: number;
  total_emissions_kg_co2e: number;
  total_distance_km: number;
  total_mass_kg: number;
  straight_line_count: number;
  potential_reduction_kg_co2e: number;
  consolidation_opportunities: number;
  verified_reduction_kg_co2e: number;
  by_material: {
    material_name: string | null;
    material_category: string | null;
    estimates: number;
    mass_kg: number;
    distance_km: number;
    emissions_kg_co2e: number;
  }[];
  by_month: { month: string; emissions_kg_co2e: number; distance_km: number }[];
};
