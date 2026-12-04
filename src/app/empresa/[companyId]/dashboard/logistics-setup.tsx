"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, Plus } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

const input =
  "h-10 w-full rounded-xl border border-[#E5EBE6] bg-white px-3 text-sm outline-none focus:border-[#27845B]";
const label = "mb-1 block text-xs font-semibold text-[#718078]";

type Props = {
  companyId: string;
  onFactorsChanged: () => void;
};

export default function LogisticsSetup({ companyId, onFactorsChanged }: Props) {
  // ---- Localização da empresa ----
  const [loc, setLoc] = useState({ city: "", state: "", address: "", postal_code: "" });
  const [locSaving, setLocSaving] = useState(false);
  const [locMsg, setLocMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // ---- Fator de emissão próprio ----
  const [f, setF] = useState({
    name: "",
    vehicle_type: "",
    operation: "road_freight",
    factor: "",
    source_name: "",
    source_url: "",
    methodology: "",
    reference_year: "",
    scope_boundary: "",
  });
  const [fSaving, setFSaving] = useState(false);
  const [fMsg, setFMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("company_logistics_locations")
        .select("city, state, address, postal_code")
        .eq("company_id", companyId)
        .maybeSingle();
      if (active && data) {
        setLoc({
          city: data.city ?? "",
          state: data.state ?? "",
          address: data.address ?? "",
          postal_code: data.postal_code ?? "",
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [companyId]);

  async function saveLocation() {
    setLocMsg(null);
    if (!loc.city.trim()) {
      setLocMsg({ ok: false, text: "Informe ao menos a cidade." });
      return;
    }
    setLocSaving(true);
    const supabase = createClient();
    const { error } = await supabase.from("company_logistics_locations").upsert(
      {
        company_id: companyId,
        city: loc.city.trim(),
        state: loc.state.trim() || null,
        address: loc.address.trim() || null,
        postal_code: loc.postal_code.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id" }
    );
    setLocSaving(false);
    setLocMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Localização salva." });
  }

  async function saveFactor() {
    setFMsg(null);
    const value = Number(f.factor.replace(",", "."));
    if (!f.name.trim() || !f.vehicle_type.trim() || !f.source_name.trim() || !f.methodology.trim()) {
      setFMsg({ ok: false, text: "Nome, veículo, fonte e metodologia são obrigatórios." });
      return;
    }
    if (!Number.isFinite(value) || value < 0 || f.factor.trim() === "") {
      setFMsg({ ok: false, text: "Informe o valor do fator conforme a fonte citada." });
      return;
    }
    setFSaving(true);
    const supabase = createClient();
    const { error } = await supabase.from("logistics_emission_factors").insert({
      name: f.name.trim(),
      vehicle_type: f.vehicle_type.trim(),
      operation: f.operation.trim() || "road_freight",
      factor_kg_co2e_per_tkm: value,
      source_name: f.source_name.trim(),
      source_url: f.source_url.trim() || null,
      methodology: f.methodology.trim(),
      reference_year: f.reference_year ? Number(f.reference_year) : null,
      scope_boundary: f.scope_boundary.trim() || null,
      is_global: false,
    });
    setFSaving(false);
    if (error) {
      setFMsg({ ok: false, text: error.message });
      return;
    }
    setFMsg({ ok: true, text: "Fator cadastrado." });
    setF({ ...f, name: "", vehicle_type: "", factor: "", source_name: "", source_url: "", methodology: "", reference_year: "", scope_boundary: "" });
    onFactorsChanged();
  }

  return (
    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#153D32]">
          <MapPin size={16} className="text-[#27845B]" />
          Local de coleta/entrega da sua empresa
        </p>
        <p className="mt-1 text-xs text-[#718078]">
          Usado como origem (se você é fornecedor) ou destino (se é comprador). A outra empresa da negociação
          também enxerga este local.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className={label}>Cidade</label>
            <input className={input} value={loc.city} onChange={(e) => setLoc({ ...loc, city: e.target.value })} />
          </div>
          <div>
            <label className={label}>UF</label>
            <input className={input} maxLength={2} value={loc.state} onChange={(e) => setLoc({ ...loc, state: e.target.value.toUpperCase() })} />
          </div>
          <div className="col-span-2">
            <label className={label}>Endereço (opcional)</label>
            <input className={input} value={loc.address} onChange={(e) => setLoc({ ...loc, address: e.target.value })} />
          </div>
          <div>
            <label className={label}>CEP (opcional)</label>
            <input className={input} value={loc.postal_code} onChange={(e) => setLoc({ ...loc, postal_code: e.target.value })} />
          </div>
        </div>
        <button
          type="button"
          onClick={saveLocation}
          disabled={locSaving}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#153D32] px-4 text-sm font-semibold text-white hover:bg-[#205442] disabled:opacity-60"
        >
          {locSaving && <Loader2 size={15} className="animate-spin" />}
          Salvar localização
        </button>
        {locMsg && <p className={`mt-2 text-xs ${locMsg.ok ? "text-[#27845B]" : "text-red-600"}`}>{locMsg.text}</p>}
      </div>

      <div className="rounded-xl border border-[#E5EBE6] bg-white p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#153D32]">
          <Plus size={16} className="text-[#27845B]" />
          Cadastrar fator de emissão (privado)
        </p>
        <p className="mt-1 text-xs text-[#718078]">
          Use apenas valores publicados por uma fonte identificável. O fator fica visível só para você; fatores
          globais são cadastrados pelo administrador.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div><label className={label}>Nome</label><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className={label}>Tipo de veículo</label><input className={input} value={f.vehicle_type} onChange={(e) => setF({ ...f, vehicle_type: e.target.value })} /></div>
          <div><label className={label}>Fator (kg CO₂e/t·km)</label><input className={input} inputMode="decimal" value={f.factor} onChange={(e) => setF({ ...f, factor: e.target.value })} /></div>
          <div><label className={label}>Operação</label><input className={input} value={f.operation} onChange={(e) => setF({ ...f, operation: e.target.value })} /></div>
          <div><label className={label}>Fonte</label><input className={input} value={f.source_name} onChange={(e) => setF({ ...f, source_name: e.target.value })} /></div>
          <div><label className={label}>Link da fonte (opcional)</label><input className={input} value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} /></div>
          <div><label className={label}>Ano de referência</label><input className={input} inputMode="numeric" value={f.reference_year} onChange={(e) => setF({ ...f, reference_year: e.target.value })} /></div>
          <div><label className={label}>Fronteira (ex.: tank-to-wheel)</label><input className={input} value={f.scope_boundary} onChange={(e) => setF({ ...f, scope_boundary: e.target.value })} /></div>
          <div className="col-span-2"><label className={label}>Metodologia</label><input className={input} value={f.methodology} onChange={(e) => setF({ ...f, methodology: e.target.value })} /></div>
        </div>
        <button
          type="button"
          onClick={saveFactor}
          disabled={fSaving}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#153D32] px-4 text-sm font-semibold text-white hover:bg-[#205442] disabled:opacity-60"
        >
          {fSaving && <Loader2 size={15} className="animate-spin" />}
          Salvar fator
        </button>
        {fMsg && <p className={`mt-2 text-xs ${fMsg.ok ? "text-[#27845B]" : "text-red-600"}`}>{fMsg.text}</p>}
      </div>
    </div>
  );
}
