// SOMENTE SERVIDOR: usado apenas pelas rotas API (usa SUPABASE_SERVICE_ROLE_KEY).
import { createClient as createSupabaseAdmin, type SupabaseClient } from "@supabase/supabase-js";
import type { LocationInput, ResolvedPoint } from "./types";

const OSRM_BASE_URL = process.env.OSRM_BASE_URL ?? "https://router.project-osrm.org";
const NOMINATIM_BASE_URL = process.env.NOMINATIM_BASE_URL ?? "https://nominatim.openstreetmap.org";
const USER_AGENT =
  process.env.GEOCODER_USER_AGENT ?? "EcoMatch/1.0 (logistica; defina GEOCODER_USER_AGENT com um contato)";

let adminClient: SupabaseClient | null | undefined;

/** Apenas para testes automatizados. */
export function __setAdminClientForTests(c: SupabaseClient | null) {
  adminClient = c;
}

/** Cliente com service_role. Nunca importar em componentes "use client". */
export function getAdminClient(): SupabaseClient | null {
  if (adminClient !== undefined) return adminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  adminClient = url && key ? createSupabaseAdmin(url, key, { auth: { persistSession: false } }) : null;
  return adminClient;
}

export function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastNominatimCall = 0;

async function throttleNominatim() {
  const wait = 1100 - (Date.now() - lastNominatimCall);
  if (wait > 0) await sleep(wait);
  lastNominatimCall = Date.now();
}

type Query = { key: string; text: string; label: string; precision: "address" | "city_centroid" };

function buildQuery(loc: LocationInput, level: "address" | "city"): Query | null {
  const city = loc.city?.trim();
  const state = loc.state?.trim();
  if (!city) return null;
  const parts =
    level === "address"
      ? [loc.address?.trim(), city, state, loc.postalCode?.trim(), "Brasil"]
      : [city, state, "Brasil"];
  const text = parts.filter(Boolean).join(", ");
  return {
    key: normalizeText(text),
    text,
    label: [city, state].filter(Boolean).join(" / "),
    precision: level === "address" ? "address" : "city_centroid",
  };
}

async function readCache(q: Query) {
  const admin = getAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("logistics_geocode_cache")
    .select("latitude, longitude, display_name")
    .eq("query_key", q.key)
    .maybeSingle();
  return data ? { lat: Number(data.latitude), lon: Number(data.longitude), name: data.display_name as string | null } : null;
}

async function writeCache(q: Query, lat: number, lon: number, name: string | null) {
  const admin = getAdminClient();
  if (!admin) return;
  await admin.from("logistics_geocode_cache").upsert({
    query_key: q.key,
    query_text: q.text,
    latitude: lat,
    longitude: lon,
    display_name: name,
    provider: "nominatim",
    precision: q.precision,
  });
}

async function geocodeOne(q: Query, allowNetwork: boolean) {
  const cached = await readCache(q);
  if (cached) return { ...cached, source: "cache" };
  if (!allowNetwork) return null;
  await throttleNominatim();
  const url = `${NOMINATIM_BASE_URL}/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(q.text)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "pt-BR" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { lat: string; lon: string; display_name?: string }[];
  const first = json[0];
  if (!first) return null;
  const lat = Number(first.lat);
  const lon = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  await writeCache(q, lat, lon, first.display_name ?? null);
  return { lat, lon, name: first.display_name ?? null, source: "nominatim" };
}

/**
 * Resolve uma localização em coordenadas reais.
 * Ordem: coordenadas informadas manualmente → geocodificação do endereço → centro da cidade.
 * Nunca inventa coordenadas: se nada for encontrado, devolve null.
 */
export async function resolvePoint(
  loc: LocationInput,
  opts: { allowNetwork?: boolean } = {}
): Promise<ResolvedPoint | null> {
  const allowNetwork = opts.allowNetwork ?? true;
  const label = [loc.city, loc.state].filter(Boolean).join(" / ") || "Local informado";

  if (
    typeof loc.latitude === "number" &&
    typeof loc.longitude === "number" &&
    Math.abs(loc.latitude) <= 90 &&
    Math.abs(loc.longitude) <= 180
  ) {
    return { label, lat: loc.latitude, lon: loc.longitude, precision: "manual_coordinates", source: "manual" };
  }

  const levels: ("address" | "city")[] = loc.address || loc.postalCode ? ["address", "city"] : ["city"];
  for (const level of levels) {
    const q = buildQuery(loc, level);
    if (!q) continue;
    try {
      const hit = await geocodeOne(q, allowNetwork);
      if (hit) {
        return { label: q.label, lat: hit.lat, lon: hit.lon, precision: q.precision, source: hit.source };
      }
    } catch {
      // tenta o próximo nível
    }
  }
  return null;
}

export type RouteResult = { distanceKm: number; shortestKm: number; routesCount: number };

/** Rota rodoviária (OSRM). `distanceKm` = rota padrão; `shortestKm` = menor entre as alternativas. */
export async function osrmRoute(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): Promise<RouteResult | null> {
  try {
    const url = `${OSRM_BASE_URL}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false&alternatives=true&steps=false`;
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { code: string; routes?: { distance: number }[] };
    if (json.code !== "Ok" || !json.routes?.length) return null;
    const dists = json.routes.map((r) => r.distance / 1000).filter((n) => Number.isFinite(n));
    if (!dists.length) return null;
    return { distanceKm: dists[0], shortestKm: Math.min(...dists), routesCount: dists.length };
  } catch {
    return null;
  }
}

/** Matriz de distâncias rodoviárias (km). Retorna null se qualquer par não for roteável. */
export async function osrmMatrix(
  points: { lat: number; lon: number }[],
  sources: number[],
  destinations: number[]
): Promise<number[][] | null> {
  try {
    const coords = points.map((p) => `${p.lon},${p.lat}`).join(";");
    const url =
      `${OSRM_BASE_URL}/table/v1/driving/${coords}?annotations=distance` +
      `&sources=${sources.join(";")}&destinations=${destinations.join(";")}`;
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { code: string; distances?: (number | null)[][] };
    if (json.code !== "Ok" || !json.distances) return null;
    const out: number[][] = [];
    for (const row of json.distances) {
      if (row.some((v) => v == null || !Number.isFinite(v))) return null;
      out.push((row as number[]).map((v) => v / 1000));
    }
    return out;
  } catch {
    return null;
  }
}

export const routingProviderName = "OSRM";
