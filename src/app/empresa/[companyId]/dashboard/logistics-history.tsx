"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BadgeCheck, Loader2, Route, TrendingDown, Truck } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { formatCo2, formatKg, formatKm } from "@/lib/logistics/format";
import type { EnvironmentSummary, EstimateRow } from "@/lib/logistics/types";

type ScenarioBrief = {
  estimate_id: string;
  scenario_type: string;
  valid: boolean;
  scope: string;
  delta_kg_co2e: number | string | null;
};

export default function LogisticsHistory({ companyId }: { companyId: string }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [onlyAccepted, setOnlyAccepted] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<EnvironmentSummary | null>(null);
  const [estimates, setEstimates] = useState<EstimateRow[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioBrief[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const toExclusive = to ? new Date(new Date(`${to}T00:00:00`).getTime() + 86400000).toISOString() : null;
      const { data, error: rpcError } = await supabase.rpc("logistics_environment_summary", {
        p_company_id: companyId,
        p_from: from ? new Date(`${from}T00:00:00`).toISOString() : null,
        p_to: toExclusive,
        p_only_accepted: onlyAccepted,
      });
      if (rpcError) throw new Error(rpcError.message);
      setSummary(data as EnvironmentSummary);

      let q = supabase
        .from("logistics_estimates")
        .select("*")
        .or(`buyer_company_id.eq.${companyId},seller_company_id.eq.${companyId}`)
        .order("created_at", { ascending: false })
        .limit(50);
      if (from) q = q.gte("created_at", new Date(`${from}T00:00:00`).toISOString());
      if (toExclusive) q = q.lt("created_at", toExclusive);
      const { data: ests, error: estError } = await q;
      if (estError) throw new Error(estError.message);
      const rows = (ests ?? []) as EstimateRow[];
      setEstimates(rows);

      if (rows.length) {
        const { data: sc, error: scError } = await supabase
          .from("logistics_scenarios")
          .select("estimate_id, scenario_type, valid, scope, delta_kg_co2e")
          .in("estimate_id", rows.map((r) => r.id));
        if (scError) throw new Error(scError.message);
        setScenarios((sc ?? []) as ScenarioBrief[]);
      } else {
        setScenarios([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar o histórico ambiental.");
    } finally {
      setLoading(false);
    }
  }, [companyId, from, to, onlyAccepted]);

  useEffect(() => {
    load();
  }, [load]);

  const s = summary;
  const maxMonth = Math.max(1, ...(s?.by_month ?? []).map((m) => Number(m.emissions_kg_co2e)));

  const comparison = estimates.map((e) => {
    const mine = scenarios.filter((x) => x.estimate_id === e.id && x.valid && x.scenario_type !== "baseline" && Number(x.delta_kg_co2e) > 0);
    const best = [...mine].sort((a, b) => Number(b.delta_kg_co2e) - Number(a.delta_kg_co2e))[0];
    return { e, best };
  });

  return (
    <section>
      <div className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-[#E5EBE6] bg-white p-5 md:grid-cols-[1fr_1fr_auto]">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#718078]">De</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 w-full rounded-xl border border-[#E5EBE6] px-3 text-sm outline-none focus:border-[#27845B]" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#718078]">Até</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 w-full rounded-xl border border-[#E5EBE6] px-3 text-sm outline-none focus:border-[#27845B]" />
        </div>
        <label className="flex items-end gap-2 pb-2 text-xs text-[#718078]">
          <input type="checkbox" checked={onlyAccepted} onChange={(e) => setOnlyAccepted(e.target.checked)} />
          Somente negociações aceitas
        </label>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#E5EBE6] bg-white p-12 text-center">
          <Loader2 className="mx-auto animate-spin text-[#27845B]" size={28} />
          <p className="mt-3 text-sm text-[#718078]">Carregando indicadores ambientais...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}</div>
      ) : !s || s.estimates_count === 0 ? (
        <div className="rounded-2xl border border-[#E5EBE6] bg-white px-6 py-14 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9F3ED] text-[#27845B]">
            <Truck size={27} />
          </div>
          <h3 className="font-semibold text-[#153D32]">Nenhuma estimativa de transporte no período</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#718078]">
            Abra uma negociação em “Recebidos” ou “Enviados” e use “Impacto ambiental do transporte” para calcular.
          </p>
        </div>
      ) : (
        <div className="space-y-7">
          {s.straight_line_count > 0 && (
            <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle size={17} className="mt-0.5 shrink-0" />
              <p>{s.straight_line_count} estimativa(s) usam distância em linha reta (aproximação, não rodoviária).</p>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-[#718078]">1 · EMISSÕES ESTIMADAS DE TRANSPORTE</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Emissões acumuladas", formatCo2(s.total_emissions_kg_co2e), "Estimativa mais recente de cada negociação"],
                ["Distância total estimada", formatKm(s.total_distance_km), "Soma dos trechos de ida"],
                ["Massa transportada", formatKg(s.total_mass_kg), "Quantidade das negociações estimadas"],
                ["Negociações estimadas", String(s.estimates_count), onlyAccepted ? "Somente aceitas" : "Aceitas e pendentes"],
              ].map(([label, value, hint]) => (
                <div key={label} className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm font-medium text-[#718078]">{label}</p>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-[#153D32]">{value}</p>
                  <p className="mt-2 text-xs text-[#9AA69E]">{hint}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold text-[#718078]">2 · REDUÇÕES POTENCIAIS SIMULADAS</p>
              <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E9F3ED] text-[#27845B]"><TrendingDown size={20} /></div>
                  <p className="text-2xl font-bold text-[#153D32]">{formatCo2(s.potential_reduction_kg_co2e)}</p>
                </div>
                <p className="mt-3 text-xs leading-5 text-[#9AA69E]">
                  Soma do melhor cenário isolado por negociação (cenários não são cumulativos). Não verificado.
                  {s.consolidation_opportunities > 0 ? ` Há ${s.consolidation_opportunities} oportunidade(s) de consolidação, não somadas por envolverem duas negociações.` : ""}
                </p>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-[#718078]">3 · REDUÇÕES VERIFICADAS (COM COMPROVAÇÃO)</p>
              <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E9F3ED] text-[#27845B]"><BadgeCheck size={20} /></div>
                  <p className="text-2xl font-bold text-[#153D32]">{formatCo2(s.verified_reduction_kg_co2e)}</p>
                </div>
                <p className="mt-3 text-xs leading-5 text-[#9AA69E]">
                  Apenas reduções com comprovação validada. Simulações nunca entram neste total.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-[#E5EBE6] bg-white">
              <div className="border-b border-[#E5EBE6] p-5"><h3 className="font-semibold text-[#153D32]">Emissões por material</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left">
                  <thead><tr className="border-b border-[#E5EBE6] bg-[#FAFBFA]">
                    {["Material", "Categoria", "Massa", "Emissões"].map((h) => <th key={h} className="px-5 py-3 text-xs font-semibold text-[#718078]">{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {s.by_material.map((m, i) => (
                      <tr key={i} className="border-b border-[#F0F3F0] last:border-0">
                        <td className="px-5 py-3 text-sm font-semibold text-[#153D32]">{m.material_name ?? "Material"}</td>
                        <td className="px-5 py-3 text-sm text-[#718078]">{m.material_category ?? "—"}</td>
                        <td className="px-5 py-3 text-sm text-[#718078]">{formatKg(m.mass_kg)}</td>
                        <td className="px-5 py-3 text-sm font-medium text-[#153D32]">{formatCo2(m.emissions_kg_co2e)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5EBE6] bg-white">
              <div className="border-b border-[#E5EBE6] p-5"><h3 className="font-semibold text-[#153D32]">Emissões por mês</h3></div>
              <div className="space-y-3 p-5">
                {s.by_month.map((m) => (
                  <div key={m.month}>
                    <div className="flex justify-between text-xs text-[#718078]">
                      <span>{m.month}</span><span>{formatCo2(m.emissions_kg_co2e)} · {formatKm(m.distance_km)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-[#F0F4F0]">
                      <div className="h-2 rounded-full bg-[#27845B]" style={{ width: `${(Number(m.emissions_kg_co2e) / maxMonth) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E5EBE6] bg-white">
            <div className="border-b border-[#E5EBE6] p-5">
              <h3 className="font-semibold text-[#153D32]">Histórico de estimativas e comparação de cenários</h3>
              <p className="mt-1 text-xs text-[#9AA69E]">Todas as estimativas calculadas (até 50), inclusive recálculos.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead><tr className="border-b border-[#E5EBE6] bg-[#FAFBFA]">
                  {["Data", "Material", "Trajeto", "Distância", "Emissões", "Melhor cenário (simulado)"].map((h) => <th key={h} className="px-5 py-3 text-xs font-semibold text-[#718078]">{h}</th>)}
                </tr></thead>
                <tbody>
                  {comparison.map(({ e, best }) => (
                    <tr key={e.id} className="border-b border-[#F0F3F0] last:border-0">
                      <td className="px-5 py-3 text-xs text-[#718078]">{new Date(e.created_at).toLocaleDateString("pt-BR")}</td>
                      <td className="px-5 py-3 text-sm font-semibold text-[#153D32]">{e.material_name ?? "Material"}</td>
                      <td className="px-5 py-3 text-xs text-[#718078]"><Route size={12} className="mr-1 inline" />{e.origin_label} → {e.destination_label}</td>
                      <td className="px-5 py-3 text-sm text-[#718078]">{formatKm(e.distance_km)}{e.distance_method === "straight_line" ? " *" : ""}</td>
                      <td className="px-5 py-3 text-sm font-medium text-[#153D32]">{formatCo2(e.emissions_kg_co2e)}</td>
                      <td className="px-5 py-3 text-xs text-[#27845B]">{best ? `−${formatCo2(best.delta_kg_co2e)}` : <span className="text-[#9AA69E]">Sem redução comprovável</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-[#E5EBE6] px-5 py-3 text-[11px] text-[#9AA69E]">
              * distância em linha reta (aproximação). Emissões de transporte estimadas; não incluem emissões evitadas
              por reciclagem ou substituição de matéria-prima.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
