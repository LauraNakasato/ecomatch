"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Info,
  Leaf,
  Lightbulb,
  Loader2,
  Route,
  Settings2,
  Truck,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { distanceMethodLabel } from "@/lib/logistics/calc";
import {
  formatCo2,
  formatFactor,
  formatKg,
  formatKm,
  formatPct,
  scenarioLabels,
} from "@/lib/logistics/format";
import type {
  EmissionFactor,
  EstimateRow,
  ScenarioResult,
  SimulationResponse,
  Suggestion,
} from "@/lib/logistics/types";
import LogisticsSetup from "./logistics-setup";

type Props = {
  interestId: string;
  companyId: string;
  materialName: string | null | undefined;
  quantityKg: number | string | null | undefined;
};

const input =
  "h-10 w-full rounded-xl border border-[#E5EBE6] bg-white px-3 text-sm outline-none focus:border-[#27845B]";

function toNum(v: unknown): number | null {
  return v == null ? null : Number(v);
}

function rowToScenario(r: Record<string, unknown>): ScenarioResult {
  return {
    id: r.id as string,
    scenario_type: r.scenario_type as ScenarioResult["scenario_type"],
    title: r.title as string,
    scope: r.scope as ScenarioResult["scope"],
    valid: Boolean(r.valid),
    invalid_reason: (r.invalid_reason as string | null) ?? null,
    distance_km: toNum(r.distance_km),
    mass_kg: Number(r.mass_kg),
    factor_kg_co2e_per_tkm: toNum(r.factor_kg_co2e_per_tkm),
    emissions_kg_co2e: toNum(r.emissions_kg_co2e),
    baseline_emissions_kg_co2e: toNum(r.baseline_emissions_kg_co2e),
    delta_kg_co2e: toNum(r.delta_kg_co2e),
    reduction_pct: toNum(r.reduction_pct),
    distance_method: (r.distance_method as ScenarioResult["distance_method"]) ?? null,
    assumptions: (r.assumptions as string[]) ?? [],
    details: (r.details as Record<string, unknown>) ?? {},
  };
}

const order: ScenarioResult["scenario_type"][] = [
  "baseline",
  "closer_supplier",
  "consolidation",
  "lower_emission_vehicle",
  "route_optimization",
];

export default function LogisticsPanel({ interestId, companyId, materialName, quantityKg }: Props) {
  const [open, setOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [factors, setFactors] = useState<EmissionFactor[]>([]);
  const [factorId, setFactorId] = useState("");
  const [quantity, setQuantity] = useState(quantityKg != null ? String(Number(quantityKg)) : "");
  const [useDest, setUseDest] = useState(false);
  const [destCity, setDestCity] = useState("");
  const [destState, setDestState] = useState("");

  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [history, setHistory] = useState<EstimateRow[]>([]);

  const loadFactors = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("logistics_emission_factors")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    const list = (data ?? []).map((f) => ({ ...f, factor_kg_co2e_per_tkm: Number(f.factor_kg_co2e_per_tkm) })) as EmissionFactor[];
    setFactors(list);
    setFactorId((current) => (current && list.some((f) => f.id === current) ? current : list[0]?.id ?? ""));
  }, []);

  const loadLatest = useCallback(async () => {
    const supabase = createClient();
    const { data: ests } = await supabase
      .from("logistics_estimates")
      .select("*")
      .eq("interest_id", interestId)
      .order("created_at", { ascending: false })
      .limit(10);
    const rows = (ests ?? []) as EstimateRow[];
    setHistory(rows);
    if (rows[0]) {
      const { data: sc } = await supabase.from("logistics_scenarios").select("*").eq("estimate_id", rows[0].id);
      setResult({
        estimate: rows[0],
        scenarios: (sc ?? []).map(rowToScenario),
        suggestions: rows[0].suggestions ?? [],
        warnings: rows[0].warnings ?? [],
      });
    }
  }, [interestId]);

  useEffect(() => {
    if (!open || loaded) return;
    (async () => {
      await Promise.all([loadFactors(), loadLatest()]);
      setLoaded(true);
    })();
  }, [open, loaded, loadFactors, loadLatest]);

  async function run() {
    setError("");
    if (!factorId) {
      setError("Selecione ou cadastre um fator de emissão.");
      return;
    }
    setRunning(true);
    try {
      const res = await fetch("/api/logistics/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interestId,
          factorId,
          quantityKg: quantity.trim() ? Number(quantity.replace(",", ".")) : null,
          destination: useDest && destCity.trim() ? { city: destCity.trim(), state: destState.trim() || null } : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Não foi possível calcular.");
      setResult(json as SimulationResponse);
      await loadLatest();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível calcular.");
    } finally {
      setRunning(false);
    }
  }

  const est = result?.estimate;
  const scenarios = result
    ? [...result.scenarios].sort((a, b) => order.indexOf(a.scenario_type) - order.indexOf(b.scenario_type))
    : [];
  const selectedFactor = factors.find((f) => f.id === factorId);

  return (
    <div className="mt-5 border-t border-[#E5EBE6] pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#F6F8F6] px-4 py-3 text-left transition hover:bg-[#EEF3EF]"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E9F3ED] text-[#27845B]">
            <Leaf size={18} />
          </span>
          <span>
            <span className="block text-sm font-semibold text-[#153D32]">Impacto ambiental do transporte</span>
            <span className="block text-xs text-[#718078]">Emissões estimadas, sugestões e simulador de cenários</span>
          </span>
        </span>
        <ChevronDown size={18} className={`text-[#718078] transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-4 space-y-5">
          {!loaded ? (
            <div className="py-8 text-center">
              <Loader2 className="mx-auto animate-spin text-[#27845B]" size={24} />
            </div>
          ) : (
            <>
              {/* Parâmetros */}
              <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
                {factors.length === 0 ? (
                  <div className="mb-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                    <p>
                      Nenhum fator de emissão disponível. Cadastre um fator com fonte e metodologia em
                      “Configurar dados logísticos” (ou peça ao administrador para cadastrar fatores globais).
                    </p>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#718078]">Veículo / fator de emissão</label>
                    <select className={input} value={factorId} onChange={(e) => setFactorId(e.target.value)} disabled={!factors.length}>
                      {factors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} — {f.vehicle_type} ({formatFactor(f.factor_kg_co2e_per_tkm)})
                        </option>
                      ))}
                    </select>
                    {selectedFactor && (
                      <p className="mt-1 text-[11px] text-[#9AA69E]">
                        Fonte: {selectedFactor.source_name}
                        {selectedFactor.reference_year ? ` (${selectedFactor.reference_year})` : ""} · {selectedFactor.methodology}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#718078]">Quantidade a transportar (kg)</label>
                    <input className={input} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                    <p className="mt-1 text-[11px] text-[#9AA69E]">Padrão: lote de “{materialName ?? "material"}”.</p>
                  </div>
                </div>

                <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-[#718078]">
                  <input type="checkbox" checked={useDest} onChange={(e) => setUseDest(e.target.checked)} />
                  Informar destino manualmente (se o comprador não cadastrou o local)
                </label>
                {useDest && (
                  <div className="mt-3 grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <input className={input} placeholder="Cidade de destino" value={destCity} onChange={(e) => setDestCity(e.target.value)} />
                    </div>
                    <input className={input} placeholder="UF" maxLength={2} value={destState} onChange={(e) => setDestState(e.target.value.toUpperCase())} />
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={run}
                    disabled={running || !factors.length}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#153D32] px-5 text-sm font-semibold text-white transition hover:bg-[#205442] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {running ? <Loader2 size={16} className="animate-spin" /> : <Truck size={16} />}
                    {running ? "Calculando rotas..." : est ? "Recalcular e simular" : "Calcular e simular"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupOpen((v) => !v)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5EBE6] px-4 text-sm font-semibold text-[#718078] hover:bg-[#F6F8F6]"
                  >
                    <Settings2 size={16} />
                    Configurar dados logísticos
                  </button>
                </div>
                {error && <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                {setupOpen && <LogisticsSetup companyId={companyId} onFactorsChanged={loadFactors} />}
              </div>

              {/* Resultado */}
              {est && (
                <>
                  {result?.warnings.map((w) => (
                    <div key={w} className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                      <p>{w}</p>
                    </div>
                  ))}

                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#718078]">EMISSÕES ESTIMADAS DE TRANSPORTE</p>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
                        <p className="text-xs text-[#9AA69E]">Emissões (t × km × fator)</p>
                        <p className="mt-1 text-lg font-bold text-[#153D32]">{formatCo2(est.emissions_kg_co2e)}</p>
                      </div>
                      <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
                        <p className="text-xs text-[#9AA69E]">Distância</p>
                        <p className="mt-1 text-lg font-bold text-[#153D32]">{formatKm(est.distance_km)}</p>
                        <p className={`mt-1 text-[11px] ${est.distance_method === "road_osrm" ? "text-[#27845B]" : "text-amber-700"}`}>
                          {distanceMethodLabel[est.distance_method]}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
                        <p className="text-xs text-[#9AA69E]">Quantidade</p>
                        <p className="mt-1 text-lg font-bold text-[#153D32]">{formatKg(est.mass_kg)}</p>
                        <p className="mt-1 text-[11px] text-[#9AA69E]">{est.origin_label} → {est.destination_label}</p>
                      </div>
                      <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
                        <p className="text-xs text-[#9AA69E]">Fator utilizado</p>
                        <p className="mt-1 text-sm font-bold text-[#153D32]">{formatFactor(est.factor_kg_co2e_per_tkm)}</p>
                        <p className="mt-1 text-[11px] text-[#9AA69E]">{est.vehicle_type} · {est.factor_source_name}</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#718078]">SIMULADOR DE CENÁRIOS — REDUÇÕES POTENCIAIS (NÃO VERIFICADAS)</p>
                    <div className="overflow-x-auto rounded-xl border border-[#E5EBE6] bg-white">
                      <table className="w-full min-w-[760px] text-left">
                        <thead>
                          <tr className="border-b border-[#E5EBE6] bg-[#FAFBFA]">
                            {["Cenário", "Distância", "Quantidade", "Fator", "Emissões", "Diferença", "Redução"].map((h) => (
                              <th key={h} className="px-4 py-3 text-xs font-semibold text-[#718078]">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {scenarios.map((s) => {
                            const isBase = s.scenario_type === "baseline";
                            return (
                              <FragmentRow key={s.scenario_type} s={s} isBase={isBase} />
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 flex gap-2 text-[11px] text-[#9AA69E]">
                      <Info size={13} className="mt-0.5 shrink-0" />
                      Cada cenário é comparado isoladamente com a configuração atual; não some os percentuais.
                      “Consolidação” refere-se ao conjunto das duas negociações envolvidas. Emissões evitadas por
                      reciclagem ou substituição de matéria-prima não estão incluídas.
                    </p>
                  </div>

                  <Suggestions items={result?.suggestions ?? []} />

                  <details className="rounded-xl border border-[#E5EBE6] bg-white p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-[#153D32]">Premissas e metodologia</summary>
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-[#718078]">
                      {est.assumptions.map((a) => <li key={a}>{a}</li>)}
                      <li>Metodologia do fator: {est.factor_methodology}{est.factor_reference_year ? ` (ref. ${est.factor_reference_year})` : ""}.</li>
                      <li>Origem localizada com precisão “{est.origin_precision}” e destino “{est.destination_precision}”.</li>
                      {scenarios.filter((s) => s.scenario_type !== "baseline").flatMap((s) => s.assumptions.map((a) => (
                        <li key={s.scenario_type + a}><strong>{scenarioLabels[s.scenario_type]}:</strong> {a}</li>
                      )))}
                    </ul>
                  </details>

                  {history.length > 1 && (
                    <div>
                      <p className="mb-2 text-xs font-semibold text-[#718078]">CÁLCULOS ANTERIORES DESTA NEGOCIAÇÃO</p>
                      <div className="space-y-1">
                        {history.slice(1).map((h) => (
                          <p key={h.id} className="text-xs text-[#718078]">
                            {new Date(h.created_at).toLocaleString("pt-BR")} — {formatCo2(h.emissions_kg_co2e)} · {formatKm(h.distance_km)} · {formatKg(h.mass_kg)}
                            {h.distance_method === "straight_line" ? " (linha reta)" : ""}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FragmentRow({ s, isBase }: { s: ScenarioResult; isBase: boolean }) {
  const ok = isBase || s.valid;
  return (
    <>
      <tr className="border-b border-[#F0F3F0] last:border-0">
        <td className="px-4 py-3 text-sm font-semibold text-[#153D32]">
          {scenarioLabels[s.scenario_type]}
          {s.scope === "combined" && <span className="ml-2 rounded-full bg-[#E9F3ED] px-2 py-0.5 text-[10px] font-semibold text-[#27845B]">2 negociações</span>}
        </td>
        <td className="px-4 py-3 text-sm text-[#718078]">{ok ? formatKm(s.distance_km) : "—"}</td>
        <td className="px-4 py-3 text-sm text-[#718078]">{formatKg(s.mass_kg)}</td>
        <td className="px-4 py-3 text-xs text-[#718078]">{ok ? formatFactor(s.factor_kg_co2e_per_tkm) : "—"}</td>
        <td className="px-4 py-3 text-sm font-medium text-[#153D32]">{ok ? formatCo2(s.emissions_kg_co2e) : "—"}</td>
        <td className="px-4 py-3 text-sm text-[#27845B]">{!isBase && s.valid ? `−${formatCo2(s.delta_kg_co2e)}` : "—"}</td>
        <td className="px-4 py-3 text-sm font-semibold text-[#27845B]">{!isBase && s.valid ? formatPct(s.reduction_pct) : "—"}</td>
      </tr>
      {!isBase && !s.valid && (
        <tr className="border-b border-[#F0F3F0] bg-[#FAFBFA] last:border-0">
          <td colSpan={7} className="px-4 py-2 text-xs text-[#9AA69E]">
            Sem redução comprovável: {s.invalid_reason}
          </td>
        </tr>
      )}
    </>
  );
}

function Suggestions({ items }: { items: Suggestion[] }) {
  if (!items.length) return null;
  const kindStyle: Record<Suggestion["kind"], string> = {
    quantified: "bg-green-50 text-green-700",
    qualitative: "bg-gray-100 text-gray-600",
    data_needed: "bg-amber-50 text-amber-700",
  };
  const kindLabel: Record<Suggestion["kind"], string> = {
    quantified: "Redução calculada",
    qualitative: "Boa prática (sem estimativa)",
    data_needed: "Sem redução comprovável",
  };
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-[#718078]">SUGESTÕES PARA REDUZIR EMISSÕES</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((s) => (
          <div key={s.id} className="rounded-xl border border-[#E5EBE6] bg-white p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9F3ED] text-[#27845B]">
                {s.scenario_type === "route_optimization" ? <Route size={16} /> : <Lightbulb size={16} />}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#153D32]">{s.title}</p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${kindStyle[s.kind]}`}>{kindLabel[s.kind]}</span>
                <p className="mt-2 text-xs leading-5 text-[#718078]">{s.description}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
