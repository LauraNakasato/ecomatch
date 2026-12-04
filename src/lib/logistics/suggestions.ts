import { formatCo2, formatKm, formatPct } from "./format";
import type { ScenarioResult, Suggestion } from "./types";

type Ctx = { distanceMethod: "road_osrm" | "straight_line"; factorSource: string };

/**
 * Sugestões derivadas SOMENTE dos cenários calculados. Só afirma redução quando o cenário
 * correspondente é válido (redução real e calculada). O resto aparece como boa prática
 * qualitativa ou como "dado necessário", sem número.
 */
export function buildSuggestions(scenarios: ScenarioResult[], ctx: Ctx): Suggestion[] {
  const out: Suggestion[] = [];
  const get = (t: ScenarioResult["scenario_type"]) => scenarios.find((s) => s.scenario_type === t);

  if (ctx.distanceMethod === "straight_line") {
    out.push({
      id: "straight-line",
      kind: "data_needed",
      title: "Distância ainda é aproximação",
      description:
        "Não foi possível obter a rota rodoviária; a distância usada é em linha reta e subestima o percurso real. As comparações entre cenários dependem de rotas rodoviárias e ficam indisponíveis até a rota ser obtida.",
    });
  }

  const specs: [ScenarioResult["scenario_type"], string, (s: ScenarioResult) => string][] = [
    [
      "closer_supplier",
      "Priorizar fornecedor geograficamente mais próximo",
      (s) =>
        `Há um fornecedor do mesmo material e categoria, com quantidade suficiente, a ${formatKm(s.distance_km)} do destino. Reduziria ${formatCo2(s.delta_kg_co2e)} (${formatPct(s.reduction_pct)}) no transporte. Preço, qualidade e disponibilidade não foram avaliados.`,
    ],
    [
      "consolidation",
      "Consolidar cargas de negociações aceitas",
      (s) =>
        `Juntar esta carga a outra negociação aceita reduz ${formatCo2(s.delta_kg_co2e)} (${formatPct(s.reduction_pct)}) em t·km no conjunto das duas negociações. Compatibilidade entre materiais e janelas de coleta não foram avaliadas.`,
    ],
    [
      "lower_emission_vehicle",
      "Avaliar veículo com menor intensidade de emissões",
      (s) =>
        `Com o fator cadastrado de menor intensidade comparável, a redução estimada é de ${formatCo2(s.delta_kg_co2e)} (${formatPct(s.reduction_pct)}). A capacidade e a disponibilidade do veículo não foram verificadas.`,
    ],
    [
      "route_optimization",
      "Usar o trajeto rodoviário mais curto",
      (s) =>
        `Uma rota alternativa é mais curta (${formatKm(s.distance_km)}), reduzindo ${formatCo2(s.delta_kg_co2e)} (${formatPct(s.reduction_pct)}). O modelo considera apenas distância, não tráfego, pedágio ou consumo real.`,
    ],
  ];

  for (const [type, title, describe] of specs) {
    const s = get(type);
    if (!s) continue;
    if (s.valid && s.delta_kg_co2e != null && s.delta_kg_co2e > 0) {
      out.push({
        id: type,
        kind: "quantified",
        title,
        description: describe(s),
        scenario_type: type,
        potential_kg_co2e: s.delta_kg_co2e,
      });
    } else {
      out.push({
        id: type,
        kind: "data_needed",
        title,
        description: `Sem redução comprovável com os dados atuais. ${s.invalid_reason ?? ""}`.trim(),
        scenario_type: type,
      });
    }
  }

  out.push(
    {
      id: "partial-loads",
      kind: "qualitative",
      title: "Evitar viagens com veículo parcialmente vazio",
      description:
        "Boa prática sem estimativa: o modelo usa um fator médio por tonelada-km e não registra a ocupação do veículo. Para quantificar, é preciso fator por veículo/ocupação e a capacidade da carga.",
    },
    {
      id: "frequency",
      kind: "qualitative",
      title: "Planejar a frequência de coleta e entrega",
      description:
        "Boa prática sem estimativa: agrupar lotes em menos viagens tende a ajudar, mas só é possível quantificar com dados de periodicidade e volumes por viagem.",
    },
    {
      id: "carriers",
      kind: "qualitative",
      title: "Comparar transportadoras e tipos de veículo",
      description: `Cadastre fatores de emissão por veículo/transportadora (com fonte e metodologia) para habilitar a comparação. Fator atual: ${ctx.factorSource}.`,
    }
  );

  return out;
}
