import type { ScenarioType } from "./types";

const nf = (max: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: max });

export const formatKg = (v: number | string | null | undefined) =>
  v == null ? "—" : `${nf(2).format(Number(v))} kg`;
export const formatCo2 = (v: number | string | null | undefined) =>
  v == null ? "—" : `${nf(2).format(Number(v))} kg CO₂e`;
export const formatKm = (v: number | string | null | undefined) =>
  v == null ? "—" : `${nf(1).format(Number(v))} km`;
export const formatPct = (v: number | string | null | undefined) =>
  v == null ? "—" : `${nf(1).format(Number(v))}%`;
export const formatFactor = (v: number | string | null | undefined) =>
  v == null ? "—" : `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(Number(v))} kg CO₂e/t·km`;

export const scenarioLabels: Record<ScenarioType, string> = {
  baseline: "Configuração atual",
  closer_supplier: "Fornecedor mais próximo",
  consolidation: "Consolidação de cargas",
  lower_emission_vehicle: "Veículo com menor fator",
  route_optimization: "Otimização da rota",
};
