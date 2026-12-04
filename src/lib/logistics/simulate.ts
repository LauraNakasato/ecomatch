// SOMENTE SERVIDOR. Orquestra: localização → geocodificação → rota OSRM → emissões → cenários → persistência.
import type { SupabaseClient } from "@supabase/supabase-js";
import { emissionsKgCo2e, evaluateConsolidation, haversineKm, reductionPct, round } from "./calc";
import { getAdminClient, normalizeText, osrmMatrix, osrmRoute, resolvePoint, routingProviderName } from "./geo";
import { scenarioLabels } from "./format";
import { buildSuggestions } from "./suggestions";
import type {
  DistanceMethod,
  EstimateRow,
  LocationInput,
  ResolvedPoint,
  ScenarioResult,
  ScenarioScope,
  ScenarioType,
  SimulationResponse,
} from "./types";

export class LogisticsError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public details?: unknown
  ) {
    super(message);
  }
}

export type SimulateInput = {
  supabase: SupabaseClient; // cliente do usuário (RLS aplica)
  userId: string;
  interestId: string;
  factorId: string;
  quantityKg?: number | null;
  originOverride?: LocationInput | null;
  destinationOverride?: LocationInput | null;
};

type MaterialRow = {
  id: string;
  company_id: string;
  material_name: string | null;
  category: string | null;
  quantity_kg: number | string | null;
  city: string | null;
  state: string | null;
};

async function companyLocation(supabase: SupabaseClient, companyId: string): Promise<LocationInput | null> {
  const { data } = await supabase
    .from("company_logistics_locations")
    .select("city, state, address, postal_code, latitude, longitude")
    .eq("company_id", companyId)
    .maybeSingle();
  if (!data) return null;
  return {
    city: data.city,
    state: data.state,
    address: data.address,
    postalCode: data.postal_code,
    latitude: data.latitude != null ? Number(data.latitude) : null,
    longitude: data.longitude != null ? Number(data.longitude) : null,
  };
}

/** Origem = local do material (cidade/UF do cadastro); usa o endereço da empresa só se for a mesma cidade/UF. */
function pickOrigin(material: MaterialRow, sellerLoc: LocationInput | null): LocationInput | null {
  if (material.city && material.state) {
    if (
      sellerLoc &&
      normalizeText(sellerLoc.city) === normalizeText(material.city) &&
      normalizeText(sellerLoc.state) === normalizeText(material.state)
    ) {
      return sellerLoc;
    }
    return { city: material.city, state: material.state };
  }
  return sellerLoc;
}

function blank(
  type: ScenarioType,
  scope: ScenarioScope,
  massKg: number,
  factor: number,
  reason: string,
  assumptions: string[] = [],
  details: Record<string, unknown> = {}
): ScenarioResult {
  return {
    scenario_type: type,
    title: scenarioLabels[type],
    scope,
    valid: false,
    invalid_reason: reason,
    distance_km: null,
    mass_kg: massKg,
    factor_kg_co2e_per_tkm: factor,
    emissions_kg_co2e: null,
    baseline_emissions_kg_co2e: null,
    delta_kg_co2e: null,
    reduction_pct: null,
    distance_method: null,
    assumptions,
    details,
  };
}

export async function simulate(input: SimulateInput): Promise<SimulationResponse> {
  const { supabase, userId, interestId, factorId } = input;
  const admin = getAdminClient();
  if (!admin) {
    throw new LogisticsError(
      "server_not_configured",
      "O servidor não está configurado para gravar estimativas (variável SUPABASE_SERVICE_ROLE_KEY ausente).",
      500
    );
  }

  // 1) Negociação (RLS: só participantes enxergam)
  const { data: interest } = await supabase
    .from("material_interests")
    .select("id, material_id, buyer_company_id, seller_company_id, status")
    .eq("id", interestId)
    .maybeSingle();
  if (!interest) throw new LogisticsError("not_found", "Negociação não encontrada ou sem permissão de acesso.", 404);
  if (!["pending", "accepted"].includes(interest.status)) {
    throw new LogisticsError("invalid_status", "A estimativa está disponível apenas para negociações pendentes ou aceitas.", 409);
  }

  const { data: material } = await supabase
    .from("materials")
    .select("id, company_id, material_name, category, quantity_kg, city, state")
    .eq("id", interest.material_id)
    .maybeSingle<MaterialRow>();
  if (!material) throw new LogisticsError("material_unavailable", "Não foi possível ler o material desta negociação.", 404);

  // 2) Fator de emissão (RLS: global ou do próprio usuário)
  const { data: factor } = await supabase
    .from("logistics_emission_factors")
    .select("*")
    .eq("id", factorId)
    .eq("is_active", true)
    .maybeSingle();
  if (!factor) throw new LogisticsError("factor_not_found", "Fator de emissão não encontrado ou inativo.", 404);
  const factorValue = Number(factor.factor_kg_co2e_per_tkm);

  // 3) Massa
  const massKg = input.quantityKg ?? Number(material.quantity_kg);
  if (!Number.isFinite(massKg) || massKg <= 0) {
    throw new LogisticsError("invalid_quantity", "Quantidade inválida: informe uma massa maior que zero (kg).", 422);
  }

  // 4) Localizações
  const sellerLoc = await companyLocation(supabase, interest.seller_company_id);
  const buyerLoc = await companyLocation(supabase, interest.buyer_company_id);
  const originLoc = input.originOverride?.city ? input.originOverride : pickOrigin(material, sellerLoc);
  const destLoc = input.destinationOverride?.city ? input.destinationOverride : buyerLoc;

  if (!originLoc?.city) {
    throw new LogisticsError("missing_origin", "O material não tem cidade/UF cadastrada e o fornecedor não informou local de coleta.", 422);
  }
  if (!destLoc?.city) {
    throw new LogisticsError(
      "missing_destination",
      "A empresa compradora ainda não informou o local de entrega. Informe um destino manualmente (cidade/UF) ou peça que ela cadastre a localização.",
      422
    );
  }

  const origin = await resolvePoint(originLoc);
  const destination = await resolvePoint(destLoc);
  if (!origin || !destination) {
    throw new LogisticsError(
      "geocode_failed",
      `Não foi possível obter coordenadas reais de ${!origin ? "origem" : "destino"}. Verifique cidade/UF/endereço.`,
      422
    );
  }

  // 5) Distância
  const warnings: string[] = [];
  const route = await osrmRoute(origin, destination);
  const method: DistanceMethod = route ? "road_osrm" : "straight_line";
  const distanceKm = route ? route.distanceKm : haversineKm(origin, destination);
  if (!route) {
    warnings.push(
      "Rota rodoviária indisponível no momento: a distância é uma APROXIMAÇÃO em linha reta e não representa o percurso real."
    );
  }
  for (const [name, p] of [["origem", origin], ["destino", destination]] as const) {
    if (p.precision === "city_centroid") {
      warnings.push(`Local de ${name} localizado pelo centro da cidade (${p.label}); a distância pode variar conforme o endereço exato.`);
    }
  }

  const baselineEmissions = emissionsKgCo2e(massKg, distanceKm, factorValue);
  const roadOk = method === "road_osrm";
  const tkmToCo2 = (kgKm: number) => (kgKm / 1000) * factorValue;

  const baseline: ScenarioResult = {
    scenario_type: "baseline",
    title: scenarioLabels.baseline,
    scope: "single",
    valid: true,
    invalid_reason: null,
    distance_km: round(distanceKm),
    mass_kg: massKg,
    factor_kg_co2e_per_tkm: factorValue,
    emissions_kg_co2e: round(baselineEmissions),
    baseline_emissions_kg_co2e: round(baselineEmissions),
    delta_kg_co2e: null,
    reduction_pct: null,
    distance_method: method,
    assumptions: [
      "Massa = quantidade do lote em kg (a negociação não registra quantidade parcial).",
      "Distância de ida; o retorno do veículo não é contabilizado.",
      `Fator: ${factor.name} (${factor.source_name}).`,
    ],
    details: { origin: origin.label, destination: destination.label },
  };

  // 6) Cenários
  const scenarios: ScenarioResult[] = [baseline];

  // 6a) Rota otimizada
  {
    const t: ScenarioType = "route_optimization";
    if (!roadOk || !route) {
      scenarios.push(blank(t, "single", massKg, factorValue, "Exige rota rodoviária obtida via OSRM; indisponível agora."));
    } else if (route.shortestKm < route.distanceKm - 1e-6) {
      const e = emissionsKgCo2e(massKg, route.shortestKm, factorValue);
      scenarios.push({
        ...baseline,
        scenario_type: t,
        title: scenarioLabels[t],
        distance_km: round(route.shortestKm),
        emissions_kg_co2e: round(e),
        delta_kg_co2e: round(baselineEmissions - e),
        reduction_pct: round(reductionPct(baselineEmissions, e) ?? 0, 2),
        assumptions: [
          "Compara a rota padrão do OSRM com a alternativa de menor distância; só considera quilômetros.",
          "Não considera tráfego, pedágios, restrições de veículo nem consumo real.",
        ],
        details: { default_km: round(route.distanceKm), shortest_km: round(route.shortestKm), routes_found: route.routesCount },
      });
    } else {
      scenarios.push(
        blank(t, "single", massKg, factorValue, `Nenhuma rota alternativa mais curta que a padrão foi encontrada (${route.routesCount} rota(s) avaliada(s)).`)
      );
    }
  }

  // 6b) Veículo com menor fator (mesma operação e mesma fronteira metodológica)
  {
    const t: ScenarioType = "lower_emission_vehicle";
    const { data: others } = await supabase
      .from("logistics_emission_factors")
      .select("*")
      .eq("is_active", true)
      .eq("operation", factor.operation)
      .neq("id", factor.id);
    const comparable = (others ?? []).filter(
      (f) =>
        normalizeText(f.scope_boundary) === normalizeText(factor.scope_boundary) &&
        Number(f.factor_kg_co2e_per_tkm) < factorValue
    );
    if (!comparable.length) {
      scenarios.push(
        blank(
          t,
          "single",
          massKg,
          factorValue,
          "Não há outro fator cadastrado, da mesma operação e mesma fronteira metodológica, com intensidade menor que o atual."
        )
      );
    } else {
      comparable.sort((a, b) => Number(a.factor_kg_co2e_per_tkm) - Number(b.factor_kg_co2e_per_tkm));
      const best = comparable[0];
      const bf = Number(best.factor_kg_co2e_per_tkm);
      const e = emissionsKgCo2e(massKg, distanceKm, bf);
      const sameSource = normalizeText(best.source_name) === normalizeText(factor.source_name);
      scenarios.push({
        ...baseline,
        scenario_type: t,
        title: scenarioLabels[t],
        factor_kg_co2e_per_tkm: bf,
        emissions_kg_co2e: round(e),
        delta_kg_co2e: round(baselineEmissions - e),
        reduction_pct: round(reductionPct(baselineEmissions, e) ?? 0, 2),
        assumptions: [
          "Mesma distância e mesma massa; muda apenas o fator de emissão.",
          "Capacidade, disponibilidade e custo do veículo não foram verificados.",
          ...(sameSource ? [] : ["Os fatores comparados vêm de fontes diferentes; confirme que são metodologicamente comparáveis."]),
        ],
        details: {
          vehicle_type: best.vehicle_type,
          factor_name: best.name,
          source: best.source_name,
          candidates: comparable.slice(0, 5).map((f) => ({ name: f.name, vehicle_type: f.vehicle_type, factor: Number(f.factor_kg_co2e_per_tkm), source: f.source_name })),
        },
      });
    }
  }

  // 6c) Fornecedor mais próximo (dados reais do catálogo)
  {
    const t: ScenarioType = "closer_supplier";
    try {
      if (!roadOk) throw new LogisticsError("x", "Comparar fornecedores exige distâncias rodoviárias; a rota atual é uma aproximação em linha reta.");
      const { data: cands } = await supabase
        .from("materials")
        .select("id, company_id, material_name, category, quantity_kg, city, state")
        .eq("publication_status", "published")
        .eq("status", "available")
        .neq("company_id", interest.buyer_company_id)
        .neq("company_id", interest.seller_company_id)
        .eq("category", material.category ?? "")
        .limit(80);
      const sameName = (cands ?? []).filter(
        (c: MaterialRow) =>
          normalizeText(c.material_name) === normalizeText(material.material_name) &&
          Number(c.quantity_kg) >= massKg &&
          c.city &&
          c.state
      );
      if (!sameName.length) {
        scenarios.push(blank(t, "single", massKg, factorValue, "Nenhum fornecedor alternativo com o mesmo material, mesma categoria e quantidade suficiente foi encontrado no catálogo."));
      } else {
        const destState = normalizeText(destLoc.state);
        sameName.sort((a: MaterialRow, b: MaterialRow) => Number(normalizeText(b.state) === destState) - Number(normalizeText(a.state) === destState));
        const places = new Map<string, { city: string; state: string; pt: ResolvedPoint | null }>();
        for (const c of sameName) {
          const k = `${normalizeText(c.city)}|${normalizeText(c.state)}`;
          if (!places.has(k) && places.size < 8) places.set(k, { city: c.city as string, state: c.state as string, pt: null });
        }
        for (const p of places.values()) p.pt = await resolvePoint({ city: p.city, state: p.state });
        const located = sameName
          .map((c: MaterialRow) => ({ c, pt: places.get(`${normalizeText(c.city)}|${normalizeText(c.state)}`)?.pt ?? null }))
          .filter((x: { c: MaterialRow; pt: ResolvedPoint | null }): x is { c: MaterialRow; pt: ResolvedPoint } => x.pt != null);
        if (!located.length) {
          scenarios.push(blank(t, "single", massKg, factorValue, "Não foi possível geolocalizar os fornecedores alternativos."));
        } else {
          const pts = [...located.map((x) => x.pt), destination];
          const m = await osrmMatrix(pts, located.map((_, i) => i), [located.length]);
          if (!m) {
            scenarios.push(blank(t, "single", massKg, factorValue, "Não foi possível calcular as rotas rodoviárias dos fornecedores alternativos agora."));
          } else {
            const ranked = located
              .map((x, i) => ({ ...x, km: m[i][0] }))
              .sort((a, b) => a.km - b.km);
            const best = ranked[0];
            if (best.km < distanceKm - 1e-6) {
              const e = emissionsKgCo2e(massKg, best.km, factorValue);
              scenarios.push({
                ...baseline,
                scenario_type: t,
                title: scenarioLabels[t],
                distance_km: round(best.km),
                emissions_kg_co2e: round(e),
                delta_kg_co2e: round(baselineEmissions - e),
                reduction_pct: round(reductionPct(baselineEmissions, e) ?? 0, 2),
                assumptions: [
                  "Candidatos: materiais publicados e disponíveis com mesmo nome e categoria, quantidade ≥ à negociada.",
                  "Origem do candidato = cidade/UF do cadastro do material (centro da cidade).",
                  "Preço, qualidade, prazo e viabilidade comercial não foram avaliados.",
                ],
                details: {
                  best: { material_id: best.c.id, location: best.pt.label, distance_km: round(best.km) },
                  candidates: ranked.slice(0, 5).map((r) => ({ material_id: r.c.id, location: r.pt.label, distance_km: round(r.km) })),
                },
              });
            } else {
              scenarios.push(blank(t, "single", massKg, factorValue, `Os ${ranked.length} fornecedor(es) alternativo(s) encontrados não estão mais próximos do que o atual (menor: ${round(best.km, 1)} km vs ${round(distanceKm, 1)} km).`));
            }
          }
        }
      }
    } catch (e) {
      scenarios.push(blank(t, "single", massKg, factorValue, e instanceof Error ? e.message : "Falha ao avaliar fornecedores alternativos."));
    }
  }

  // 6d) Consolidação (comparada em t·km; só vale se reduzir)
  {
    const t: ScenarioType = "consolidation";
    try {
      if (!roadOk) throw new LogisticsError("x", "Consolidar exige distâncias rodoviárias; a rota atual é uma aproximação em linha reta.");
      const { data: others } = await supabase
        .from("material_interests")
        .select("id, material_id, buyer_company_id, seller_company_id, status")
        .eq("status", "accepted")
        .neq("id", interest.id)
        .or(`buyer_company_id.eq.${interest.buyer_company_id},seller_company_id.eq.${interest.seller_company_id}`)
        .order("created_at", { ascending: false })
        .limit(20);
      const rows = others ?? [];
      const sameRoute = rows.filter((o) => o.buyer_company_id === interest.buyer_company_id && o.seller_company_id === interest.seller_company_id);
      const cands = rows
        .filter((o) => !(o.buyer_company_id === interest.buyer_company_id && o.seller_company_id === interest.seller_company_id))
        .slice(0, 4);

      type Evaluated = { interestId: string; materialName: string | null; kind: "pickup" | "drop"; separateKm: number; consolidatedKm: number; separateKgKm: number; consolidatedKgKm: number; order: string; massKg: number; reduces: boolean };
      const evaluated: Evaluated[] = [];

      if (cands.length) {
        const { data: mats } = await supabase
          .from("materials")
          .select("id, company_id, material_name, category, quantity_kg, city, state")
          .in("id", cands.map((c) => c.material_id));
        const matById = new Map((mats ?? []).map((m: MaterialRow) => [m.id, m]));
        for (const o of cands) {
          const om = matById.get(o.material_id);
          const otherMass = om ? Number(om.quantity_kg) : NaN;
          if (!om || !Number.isFinite(otherMass) || otherMass <= 0) continue;
          const kind = o.buyer_company_id === interest.buyer_company_id ? "pickup" : "drop";
          let otherLoc: LocationInput | null;
          if (kind === "pickup") otherLoc = pickOrigin(om, await companyLocation(supabase, o.seller_company_id));
          else otherLoc = await companyLocation(supabase, o.buyer_company_id);
          if (!otherLoc?.city) continue;
          const otherPt = await resolvePoint(otherLoc);
          if (!otherPt) continue;
          // pickup: [A=origem atual, B=outra origem, D=destino]; drop: [O=origem, X=destino atual, Y=outro destino]
          const pts = kind === "pickup" ? [origin, otherPt, destination] : [origin, destination, otherPt];
          const idx = [0, 1, 2];
          const M = await osrmMatrix(pts, idx, idx);
          if (!M) continue;
          const key = kind === "pickup" ? { A: 0, B: 1, S: 2 } : { S: 0, A: 1, B: 2 };
          const ev = evaluateConsolidation(kind, { first: "A", second: "B", shared: "S" }, massKg, otherMass, (f, to) => M[key[f as "A" | "B" | "S"]][key[to as "A" | "B" | "S"]]);
          evaluated.push({
            interestId: o.id, materialName: om.material_name, kind,
            separateKm: ev.separateVehicleKm, consolidatedKm: ev.consolidatedVehicleKm,
            separateKgKm: ev.separateKgKm, consolidatedKgKm: ev.consolidatedKgKm,
            order: ev.order, massKg: massKg + otherMass, reduces: ev.reducesTkm,
          });
        }
      }

      const best = evaluated.filter((e) => e.reduces).sort((a, b) => (b.separateKgKm - b.consolidatedKgKm) - (a.separateKgKm - a.consolidatedKgKm))[0];
      const note = sameRoute.length
        ? ` Há ${sameRoute.length} outra(s) negociação(ões) aceita(s) na mesma rota: juntá-las não altera t·km no modelo atual (pode reduzir viagens, mas isso exige fator por veículo-km, não cadastrado).`
        : "";
      if (!best) {
        // Em t·km, juntar cargas (massa acumulada) nunca reduz a métrica; o ganho real seria em viagens/km de veículo.
        const kmSaver = evaluated
          .filter((e) => e.separateKm - e.consolidatedKm > 0.05)
          .sort((a, b) => (b.separateKm - b.consolidatedKm) - (a.separateKm - a.consolidatedKm))[0];
        const reason = kmSaver
          ? `Consolidar com outra negociação aceita economizaria cerca de ${round(kmSaver.separateKm - kmSaver.consolidatedKm, 1)} km de percurso de veículo (uma viagem a menos), mas o cálculo por tonelada-km não converte isso em CO₂e. Para quantificar, é preciso um fator por veículo-km e a capacidade do veículo, que não estão cadastrados.${note}`
          : evaluated.length
            ? `As ${evaluated.length} negociação(ões) aceita(s) avaliadas não reduzem t·km nem km de percurso quando consolidadas.${note}`
            : `Nenhuma outra negociação aceita com o mesmo comprador ou fornecedor (e localização conhecida) foi encontrada.${note}`;
        scenarios.push(
          blank(t, "combined", massKg, factorValue, reason, [], kmSaver ? { vehicle_km_saved: round(kmSaver.separateKm - kmSaver.consolidatedKm, 1), other_interest_id: kmSaver.interestId, separate_trips_km: round(kmSaver.separateKm), consolidated_route_km: round(kmSaver.consolidatedKm) } : {})
        );
      } else {
        const sepE = tkmToCo2(best.separateKgKm);
        const conE = tkmToCo2(best.consolidatedKgKm);
        scenarios.push({
          scenario_type: t,
          title: scenarioLabels[t],
          scope: "combined",
          valid: true,
          invalid_reason: null,
          distance_km: round(best.consolidatedKm),
          mass_kg: best.massKg,
          factor_kg_co2e_per_tkm: factorValue,
          emissions_kg_co2e: round(conE),
          baseline_emissions_kg_co2e: round(sepE),
          delta_kg_co2e: round(sepE - conE),
          reduction_pct: round(reductionPct(sepE, conE) ?? 0, 2),
          distance_method: "road_osrm",
          assumptions: [
            "Compara as duas negociações em viagens separadas vs. uma rota combinada, em t·km (massa × distância por trecho).",
            "Valores referem-se ao CONJUNTO das duas negociações, não só a esta; não somar com outros cenários.",
            "Usa a quantidade total dos lotes; compatibilidade entre materiais e janelas de coleta não avaliadas.",
            ...(note ? [note.trim()] : []),
          ],
          details: {
            other_interest_id: best.interestId,
            other_material: best.materialName,
            type: best.kind === "pickup" ? "Mesmo comprador: coletas combinadas" : "Mesmo fornecedor: entregas combinadas",
            order: best.order,
            separate_trips_km: round(best.separateKm),
            consolidated_route_km: round(best.consolidatedKm),
            evaluated: evaluated.map((e) => ({ interest_id: e.interestId, reduces_tkm: e.reduces })),
          },
        });
      }
    } catch (e) {
      scenarios.push(blank(t, "combined", massKg, factorValue, e instanceof Error ? e.message : "Falha ao avaliar consolidação."));
    }
  }

  // 7) Sugestões
  const suggestions = buildSuggestions(scenarios, {
    distanceMethod: method,
    factorSource: `${factor.name} — ${factor.source_name}`,
  });

  // 8) Persistência (somente servidor, após validar a participação via RLS acima)
  const { data: est, error: estErr } = await admin
    .from("logistics_estimates")
    .insert({
      interest_id: interest.id,
      material_id: material.id,
      buyer_company_id: interest.buyer_company_id,
      seller_company_id: interest.seller_company_id,
      material_name: material.material_name,
      material_category: material.category,
      mass_kg: massKg,
      distance_km: round(distanceKm),
      distance_method: method,
      routing_provider: roadOk ? routingProviderName : null,
      origin_label: origin.label,
      destination_label: destination.label,
      origin_lat: origin.lat,
      origin_lon: origin.lon,
      destination_lat: destination.lat,
      destination_lon: destination.lon,
      origin_precision: origin.precision,
      destination_precision: destination.precision,
      emission_factor_id: factor.id,
      vehicle_type: factor.vehicle_type,
      factor_kg_co2e_per_tkm: factorValue,
      factor_source_name: factor.source_name,
      factor_methodology: factor.methodology,
      factor_reference_year: factor.reference_year,
      emissions_kg_co2e: round(baselineEmissions),
      assumptions: baseline.assumptions,
      suggestions,
      warnings,
      created_by: userId,
    })
    .select("*")
    .single();
  if (estErr || !est) {
    throw new LogisticsError("persist_failed", `Não foi possível salvar a estimativa: ${estErr?.message ?? "erro desconhecido"}`, 500);
  }

  const { data: savedScenarios, error: scErr } = await admin
    .from("logistics_scenarios")
    .insert(
      scenarios.map((s) => ({
        estimate_id: est.id,
        interest_id: interest.id,
        buyer_company_id: interest.buyer_company_id,
        seller_company_id: interest.seller_company_id,
        created_by: userId,
        ...s,
      }))
    )
    .select("*");
  if (scErr) warnings.push(`Estimativa salva, mas os cenários não foram persistidos: ${scErr.message}`);

  const withIds = scenarios.map((s) => ({ ...s, id: savedScenarios?.find((r) => r.scenario_type === s.scenario_type)?.id }));
  return { estimate: est as EstimateRow, scenarios: withIds, suggestions, warnings };
}
