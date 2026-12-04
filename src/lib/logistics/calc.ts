import type { DistanceMethod } from "./types";

export const EARTH_RADIUS_KM = 6371.0088;

export function haversineKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Emissões (kg CO2e) = massa (t) × distância (km) × fator (kg CO2e/t·km). */
export function emissionsKgCo2e(
  massKg: number,
  distanceKm: number,
  factorKgPerTkm: number
): number {
  for (const [n, v] of [
    ["massa", massKg],
    ["distância", distanceKm],
    ["fator", factorKgPerTkm],
  ] as const) {
    if (!Number.isFinite(v) || v < 0) {
      throw new Error(`Valor inválido para ${n}: ${v}`);
    }
  }
  return (massKg / 1000) * distanceKm * factorKgPerTkm;
}

export function reductionPct(base: number, scenario: number): number | null {
  if (!Number.isFinite(base) || base <= 0) return null;
  return ((base - scenario) / base) * 100;
}

export function round(value: number, digits = 3): number {
  const p = 10 ** digits;
  return Math.round(value * p) / p;
}

export const distanceMethodLabel: Record<DistanceMethod, string> = {
  road_osrm: "Distância rodoviária (roteamento OSRM)",
  straight_line: "Aproximação em linha reta (não é distância rodoviária)",
};

export type ConsolidationKind = "pickup" | "drop";

export type ConsolidationEvaluation = {
  kind: ConsolidationKind;
  separateKgKm: number;
  consolidatedKgKm: number;
  separateVehicleKm: number;
  consolidatedVehicleKm: number;
  order: string;
  reducesTkm: boolean;
};

/**
 * Consolidação de duas cargas, comparada em t·km (única métrica que o modelo suporta).
 *  - "pickup": dois fornecedores (A, B) → mesmo comprador D.
 *      separado: mA·d(A,D) + mB·d(B,D); consolidado: A→B→D ou B→A→D (melhor ordem).
 *  - "drop": mesmo fornecedor O → dois compradores (X, Y).
 *      separado: mX·d(O,X) + mY·d(O,Y); consolidado: O→X→Y ou O→Y→X (melhor ordem).
 * `d(from, to)` devolve a distância rodoviária (km) entre dois pontos.
 */
export function evaluateConsolidation(
  kind: ConsolidationKind,
  p: { first: string; second: string; shared: string },
  mFirst: number,
  mSecond: number,
  d: (from: string, to: string) => number
): ConsolidationEvaluation {
  const { first: a, second: b, shared: s } = p;
  if (kind === "pickup") {
    const separateKgKm = mFirst * d(a, s) + mSecond * d(b, s);
    const ab = mFirst * d(a, b) + (mFirst + mSecond) * d(b, s);
    const ba = mSecond * d(b, a) + (mFirst + mSecond) * d(a, s);
    const useAB = ab <= ba;
    return {
      kind,
      separateKgKm,
      consolidatedKgKm: Math.min(ab, ba),
      separateVehicleKm: d(a, s) + d(b, s),
      consolidatedVehicleKm: useAB ? d(a, b) + d(b, s) : d(b, a) + d(a, s),
      order: useAB ? "fornecedor atual → outro fornecedor → comprador" : "outro fornecedor → fornecedor atual → comprador",
      reducesTkm: Math.min(ab, ba) < separateKgKm,
    };
  }
  const separateKgKm = mFirst * d(s, a) + mSecond * d(s, b);
  const ab = (mFirst + mSecond) * d(s, a) + mSecond * d(a, b);
  const ba = (mFirst + mSecond) * d(s, b) + mFirst * d(b, a);
  const useAB = ab <= ba;
  return {
    kind,
    separateKgKm,
    consolidatedKgKm: Math.min(ab, ba),
    separateVehicleKm: d(s, a) + d(s, b),
    consolidatedVehicleKm: useAB ? d(s, a) + d(a, b) : d(s, b) + d(b, a),
    order: useAB ? "fornecedor → comprador atual → outro comprador" : "fornecedor → outro comprador → comprador atual",
    reducesTkm: Math.min(ab, ba) < separateKgKm,
  };
}
