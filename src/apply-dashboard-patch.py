#!/usr/bin/env python3
"""Aplica as 5 alterações mínimas no dashboard-content.tsx (preserva todo o restante do arquivo).
Uso: python3 apply-dashboard-patch.py caminho/para/dashboard-content.tsx
Idempotente: se já aplicado, não faz nada. Falha (sem escrever) se algum trecho não for encontrado."""
import sys, pathlib

path = pathlib.Path(sys.argv[1])
src = path.read_text(encoding="utf-8")
if "LogisticsPanel" in src:
    print("Já aplicado."); sys.exit(0)

def once(text, old, new, name):
    n = text.count(old)
    if n != 1:
        sys.exit(f"ERRO: trecho '{name}' encontrado {n}x (esperado 1x). Nada foi alterado.")
    return text.replace(old, new)

# 1) imports
src = once(src, '  Search,\n  Settings,\n  Trash2,\n  X,\n} from "lucide-react";',
           '  Search,\n  Settings,\n  Trash2,\n  Truck,\n  X,\n} from "lucide-react";', "import lucide")
src = once(src, 'import MaterialForm from "./material-form";',
           'import MaterialForm from "./material-form";\nimport LogisticsPanel from "./logistics-panel";\nimport LogisticsHistory from "./logistics-history";', "import MaterialForm")

# 2) estado da sub-visão
src = once(src, '  const [negotiationFilter, setNegotiationFilter] = useState("received");',
           '  const [negotiationFilter, setNegotiationFilter] = useState("received");\n  const [negotiationsView, setNegotiationsView] = useState<"list" | "impact">("list");', "state")

# 3) alternador + abertura do bloco condicional, logo após o cabeçalho de Negociações
old_header = '''                <p className="mt-2 text-sm text-[#718078]">
                  Acompanhe os interesses recebidos e os materiais nos quais
                  sua empresa demonstrou interesse.
                </p>
              </div>
'''
new_header = old_header + '''
              <div className="mb-6 flex flex-wrap gap-2">
                <button
                  onClick={() => setNegotiationsView("list")}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${negotiationsView === "list"
                    ? "bg-[#153D32] text-white"
                    : "border border-[#E5EBE6] bg-white text-[#718078] hover:bg-[#F6F8F6]"
                    }`}
                >
                  Negociações
                </button>
                <button
                  onClick={() => setNegotiationsView("impact")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${negotiationsView === "impact"
                    ? "bg-[#153D32] text-white"
                    : "border border-[#E5EBE6] bg-white text-[#718078] hover:bg-[#F6F8F6]"
                    }`}
                >
                  <Truck size={16} />
                  Impacto ambiental
                </button>
              </div>

              {negotiationsView === "impact" ? (
                <LogisticsHistory companyId={companyId} />
              ) : (
                <>
'''
src = once(src, old_header, new_header, "header negociações")

# 4) fechamento do bloco condicional
old_end = '''                })()
              )}
            </section>
          )}

          {/* MINHA EMPRESA */}'''
new_end = '''                })()
              )}
                </>
              )}
            </section>
          )}

          {/* MINHA EMPRESA */}'''
src = once(src, old_end, new_end, "fim negociações")

# 5) painel de impacto em cada negociação pendente/aceita
old_rej = '''                            {item.status === "rejected" && (
                              <p className="mt-4 border-t border-[#E5EBE6] pt-4 text-sm text-red-600">
                                Este interesse foi recusado.
                              </p>
                            )}
                          </article>'''
new_rej = '''                            {item.status === "rejected" && (
                              <p className="mt-4 border-t border-[#E5EBE6] pt-4 text-sm text-red-600">
                                Este interesse foi recusado.
                              </p>
                            )}

                            {(item.status === "pending" ||
                              item.status === "accepted") && (
                              <LogisticsPanel
                                interestId={item.id}
                                companyId={companyId}
                                materialName={item.material?.material_name}
                                quantityKg={item.material?.quantity_kg}
                              />
                            )}
                          </article>'''
src = once(src, old_rej, new_rej, "article negociação")

path.write_text(src, encoding="utf-8")
print("OK: dashboard-content.tsx atualizado.")
