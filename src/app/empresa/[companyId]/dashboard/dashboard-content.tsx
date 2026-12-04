
"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  Clock3,
  LayoutDashboard,
  Leaf,
  Loader2,
  MessageCircle,
  MessageSquare,
  Package,
  Plus,
  Recycle,
  Search,
  Settings,
  Trash2,
  Truck,
  X,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import MaterialForm from "./material-form";
import LogisticsPanel from "./logistics-panel";
import LogisticsHistory from "./logistics-history";

type Props = {
  companyId: string;
  stats: {
    label: string;
    value: string;
    description: string;
    color: string;
    icon: string;
  }[];
  companiesCount: number;
  materialsCount: number;
  matchesCount: number;
  carbonSaved: number;
  hasDatabaseError: boolean;
  recentMaterials: {
    id: string;
    material_name: string | null;
    category: string | null;
    quantity_kg: number | string | null;
    status: string | null;
    publication_status: string | null;
    created_at: string;
  }[];
  recentError: boolean;
};

type OwnMaterial = {
  id: string;
  material_name: string | null;
  category: string | null;
  subcategory: string | null;
  description: string | null;
  quantity_kg: number | string | null;
  price: number | string | null;
  pricing_type: string | null;
  publication_status: string | null;
  city: string | null;
  state: string | null;
  image_urls: string[] | null;
  created_at: string;
};

type ExploreMaterial = OwnMaterial & {
  company_id: string;
};

type Negotiation = {
  id: string;
  material_id: string;
  buyer_company_id: string;
  seller_company_id: string;
  message: string | null;
  status: string;
  created_at: string;
  material?: {
    material_name: string | null;
    category: string | null;
    quantity_kg: number | string | null;
    price: number | string | null;
    pricing_type: string | null;
    city: string | null;
    state: string | null;
  };
  buyer?: {
    company_name: string | null;
    trade_name: string | null;
    email: string | null;
    phone: string | null;
  };
  seller?: {
    company_name: string | null;
    trade_name: string | null;
    email: string | null;
    phone: string | null;
  };
};

type DialogState =
  | {
    type: "interest";
    interestId: string;
    status: "accepted" | "rejected";
  }
  | {
    type: "cancelNegotiation";
    materialId: string;
  }
  | {
    type: "delete";
    materialId: string;
  }
  | {
    type: "message";
    title: string;
    message: string;
  }
  | null;

function formatWeight(value: number | string | null | undefined) {
  return `${new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 1,
  }).format(Number(value ?? 0))} kg`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("pt-BR");
}

function formatPrice(value: number | string | null | undefined) {
  if (value == null) return "A combinar";

  return `R$ ${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value))}`;
}

function getWhatsAppUrl(
  phone: string | null | undefined,
  materialName: string
) {
  if (!phone) return null;

  let number = phone.replace(/\D/g, "");

  // Adiciona o código do Brasil quando o telefone foi cadastrado
  // somente com DDD e número.
  if (number.length === 10 || number.length === 11) {
    number = `55${number}`;
  }

  // Aceita somente números brasileiros com DDD.
  if (
    !number.startsWith("55") ||
    (number.length !== 12 && number.length !== 13)
  ) {
    return null;
  }

  const message = `Olá! Vi seu interesse no material "${materialName}" pela plataforma EcoMatch. Gostaria de conversar para combinar os detalhes da negociação, incluindo preço, transporte e retirada.`;

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

const iconMap = {
  building: Building2,
  package: Package,
  matches: ArrowLeftRight,
  leaf: Leaf,
};

const statusLabels: Record<string, { label: string; style: string }> = {
  pending: {
    label: "Pendente",
    style: "bg-amber-50 text-amber-700",
  },
  accepted: {
    label: "Aceito",
    style: "bg-green-50 text-green-700",
  },
  rejected: {
    label: "Recusado",
    style: "bg-red-50 text-red-700",
  },
  cancelled: {
    label: "Cancelado",
    style: "bg-gray-100 text-gray-600",
  },
};

export default function DashboardContent({
  companyId,
  stats,
  companiesCount,
  materialsCount,
  matchesCount,
  hasDatabaseError,
  recentMaterials,
  recentError,
}: Props) {
  const [activeTab, setActiveTab] = useState("overview");

  const [ownMaterials, setOwnMaterials] = useState<OwnMaterial[]>([]);
  const [loadingOwnMaterials, setLoadingOwnMaterials] = useState(false);
  const [ownMaterialsError, setOwnMaterialsError] = useState("");

  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(
    null
  );

  const [exploreMaterials, setExploreMaterials] = useState<ExploreMaterial[]>(
    []
  );
  const [loadingExplore, setLoadingExplore] = useState(false);
  const [exploreError, setExploreError] = useState("");

  const [interestStatuses, setInterestStatuses] = useState<
    Record<string, string>
  >({});
  const [interestSubmittingId, setInterestSubmittingId] = useState<
    string | null
  >(null);
  const [interestError, setInterestError] = useState("");

  const [negotiations, setNegotiations] = useState<Negotiation[]>([]);
  const [loadingNegotiations, setLoadingNegotiations] = useState(false);
  const [negotiationsError, setNegotiationsError] = useState("");
  const [negotiationFilter, setNegotiationFilter] = useState("received");
  const [negotiationsView, setNegotiationsView] = useState<"list" | "impact">("list");
  const [updatingInterestId, setUpdatingInterestId] = useState<string | null>(
    null
  );

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todas");

  // Estado da janela personalizada de confirmação e mensagens.
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogLoading, setDialogLoading] = useState(false);

  // Carregar materiais da empresa identificada pela rota.
  useEffect(() => {
    let active = true;

    async function loadOwnMaterials() {
      setLoadingOwnMaterials(true);
      setOwnMaterialsError("");

      const supabase = createClient();

      try {
        const { data, error } = await supabase
          .from("materials")
          .select(`
            id,
            material_name,
            category,
            subcategory,
            description,
            quantity_kg,
            price,
            pricing_type,
            publication_status,
            city,
            state,
            image_urls,
            created_at
          `)
          .eq("company_id", companyId)
          .order("created_at", { ascending: false });

        if (error) throw new Error(error.message);

        if (active) {
          setOwnMaterials((data ?? []) as OwnMaterial[]);
        }
      } catch (err) {
        if (active) {
          setOwnMaterialsError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar seus materiais."
          );
        }
      } finally {
        if (active) setLoadingOwnMaterials(false);
      }
    }

    loadOwnMaterials();

    return () => {
      active = false;
    };
  }, [companyId]);

  // Carregar materiais publicados por outras empresas.
  useEffect(() => {
    if (activeTab !== "explore") return;

    let active = true;

    async function loadExploreMaterials() {
      setLoadingExplore(true);
      setExploreError("");
      setInterestError("");

      try {
        const supabase = createClient();

        const { data, error } = await supabase
          .from("materials")
          .select(`
            id,
            company_id,
            material_name,
            category,
            subcategory,
            description,
            quantity_kg,
            price,
            pricing_type,
            status,
            publication_status,
            city,
            state,
            image_urls,
            created_at
          `)
          .eq("publication_status", "published")
          .eq("status", "available")
          .neq("company_id", companyId)

        if (error) throw new Error(error.message);

        const materials = (data ?? []) as ExploreMaterial[];
        let statuses: Record<string, string> = {};

        if (materials.length > 0) {
          const { data: interests, error: interestsError } = await supabase
            .from("material_interests")
            .select("material_id, status")
            .eq("buyer_company_id", companyId)
            .in(
              "material_id",
              materials.map((material) => material.id)
            );

          if (interestsError) {
            throw new Error(
              "Não foi possível verificar seus interesses: " +
              interestsError.message
            );
          }

          statuses = Object.fromEntries(
            (interests ?? []).map((interest) => [
              interest.material_id,
              interest.status,
            ])
          );
        }

        if (active) {
          setExploreMaterials(materials);
          setInterestStatuses(statuses);
        }
      } catch (err) {
        if (active) {
          setExploreError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o catálogo."
          );
        }
      } finally {
        if (active) setLoadingExplore(false);
      }
    }

    loadExploreMaterials();

    return () => {
      active = false;
    };
  }, [activeTab, companyId]);

  // Carregar negociações recebidas e enviadas pela empresa da rota.
  useEffect(() => {
    if (activeTab !== "matches") return;

    let active = true;

    async function loadNegotiations() {
      setLoadingNegotiations(true);
      setNegotiationsError("");

      try {
        const supabase = createClient();

        const { data: interests, error: interestsError } = await supabase
          .from("material_interests")
          .select(`
            id,
            material_id,
            buyer_company_id,
            seller_company_id,
            message,
            status,
            created_at
          `)
          .or(
            `buyer_company_id.eq.${companyId},seller_company_id.eq.${companyId}`
          )
          .order("created_at", { ascending: false });

        if (interestsError) {
          throw new Error(interestsError.message);
        }

        const rows = interests ?? [];

        const materialIds = [
          ...new Set(rows.map((item) => item.material_id)),
        ];

        const companyIds = [
          ...new Set(
            rows.flatMap((item) => [
              item.buyer_company_id,
              item.seller_company_id,
            ])
          ),
        ];

        let materialsData: {
          id: string;
          material_name: string | null;
          category: string | null;
          quantity_kg: number | string | null;
          price: number | string | null;
          pricing_type: string | null;
          city: string | null;
          state: string | null;
        }[] = [];

        let companiesData: {
          id: string;
          company_name: string | null;
          trade_name: string | null;
          email: string | null;
          phone: string | null;
        }[] = [];

        if (materialIds.length > 0) {
          const { data, error } = await supabase
            .from("materials")
            .select(`
              id,
              material_name,
              category,
              quantity_kg,
              price,
              pricing_type,
              city,
              state
            `)
            .in("id", materialIds);

          if (error) throw new Error(error.message);

          materialsData = data ?? [];
        }


        if (companyIds.length > 0) {
          const { data, error } = await supabase.rpc(
            "get_negotiation_companies"
          );

          if (error) throw new Error(error.message);

          companiesData = (data ?? []).map(
            (item: {
              id: string;
              company_name: string;
              trade_name: string | null;
              phone: string | null;
            }) => ({
              ...item,
              email: null,
            })
          );
        }

        const materialsById = new Map(
          materialsData.map((item) => [item.id, item])
        );

        const companiesById = new Map(
          companiesData.map((item) => [item.id, item])
        );

        const formatted: Negotiation[] = rows.map((item) => ({
          ...item,
          material: materialsById.get(item.material_id),
          buyer: companiesById.get(item.buyer_company_id),
          seller: companiesById.get(item.seller_company_id),
        }));

        if (active) {
          setNegotiations(formatted);
        }
      } catch (err) {
        if (active) {
          setNegotiationsError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar as negociações."
          );
        }
      } finally {
        if (active) setLoadingNegotiations(false);
      }
    }

    loadNegotiations();

    return () => {
      active = false;
    };
  }, [activeTab, companyId]);

  // Enviar interesse em um material.
  async function handleInterest(material: ExploreMaterial) {
    if (!companyId) {
      setInterestError("Não foi possível identificar sua empresa.");
      return;
    }

    if (material.company_id === companyId) {
      setInterestError(
        "Sua empresa não pode demonstrar interesse no próprio material."
      );
      return;
    }

    if (interestStatuses[material.id]) return;

    setInterestSubmittingId(material.id);
    setInterestError("");

    const supabase = createClient();

    try {
      const { error } = await supabase.from("material_interests").insert({
        material_id: material.id,
        buyer_company_id: companyId,
        seller_company_id: material.company_id,
      });

      if (error) {
        if (error.code === "23505") {
          const { data: existingInterest, error: lookupError } =
            await supabase
              .from("material_interests")
              .select("status")
              .eq("material_id", material.id)
              .eq("buyer_company_id", companyId)
              .maybeSingle();

          if (!lookupError && existingInterest) {
            setInterestStatuses((previous) => ({
              ...previous,
              [material.id]: existingInterest.status,
            }));
            return;
          }

          throw new Error(
            "Sua empresa já demonstrou interesse nesse material."
          );
        }

        throw new Error(error.message);
      }

      setInterestStatuses((previous) => ({
        ...previous,
        [material.id]: "pending",
      }));
    } catch (err) {
      setInterestError(
        err instanceof Error
          ? err.message
          : "Não foi possível registrar seu interesse."
      );
    } finally {
      setInterestSubmittingId(null);
    }
  }

  // Abre a confirmação personalizada para aceitar ou recusar.
  function updateInterestStatus(
    interestId: string,
    status: "accepted" | "rejected"
  ) {
    if (!companyId) {
      setDialog({
        type: "message",
        title: "Não foi possível continuar",
        message: "Não foi possível identificar sua empresa.",
      });
      return;
    }

    setDialog({
      type: "interest",
      interestId,
      status,
    });
  }

  function cancelNegotiation(materialId: string) {
    if (!companyId) {
      setDialog({
        type: "message",
        title: "Não foi possível continuar",
        message: "Não foi possível identificar sua empresa.",
      });
      return;
    }

    setDialog({
      type: "cancelNegotiation",
      materialId,
    });
  }

  // Abre a confirmação personalizada para excluir material.
  function deleteMaterial(materialId: string) {
    setDialog({
      type: "delete",
      materialId,
    });
  }

  // Executa a ação confirmada na janela personalizada.

  async function confirmDialogAction() {
    if (!dialog || dialogLoading) return;

    const currentDialog = dialog;

    if (currentDialog.type === "message") {
      setDialog(null);
      return;
    }

    setDialogLoading(true);

    try {
      const supabase = createClient();

      if (currentDialog.type === "interest") {
        setUpdatingInterestId(currentDialog.interestId);

        const { data, error } = await supabase.rpc(
          "respond_to_material_interest",
          {
            p_interest_id: currentDialog.interestId,
            p_status: currentDialog.status,
          }
        );

        if (error) throw new Error(error.message);

        if (!data || data.length === 0) {
          throw new Error("Não foi possível atualizar o interesse.");
        }

        setNegotiations((previous) => {
          const selectedInterest = previous.find(
            (item) => item.id === currentDialog.interestId
          );

          return previous.map((item) => {
            if (item.id === currentDialog.interestId) {
              return {
                ...item,
                status: currentDialog.status,
              };
            }

            if (
              currentDialog.status === "accepted" &&
              selectedInterest &&
              item.material_id === selectedInterest.material_id &&
              item.status === "pending"
            ) {
              return {
                ...item,
                status: "cancelled",
              };
            }

            return item;
          });
        });

        setDialog(null);
      }

      if (currentDialog.type === "cancelNegotiation") {
        const { data, error } = await supabase.rpc(
          "cancel_material_negotiation",
          {
            p_material_id: currentDialog.materialId,
          }
        );

        if (error) throw new Error(error.message);

        if (!data || data.length === 0) {
          throw new Error("Não foi possível cancelar a negociação.");
        }

        setNegotiations((previous) =>
          previous.map((item) =>
            item.material_id === currentDialog.materialId &&
              item.status === "accepted"
              ? {
                ...item,
                status: "cancelled",
              }
              : item
          )
        );

        setDialog(null);
      }

      if (currentDialog.type === "delete") {
        setDeletingMaterialId(currentDialog.materialId);

        const { error } = await supabase
          .from("materials")
          .delete()
          .eq("id", currentDialog.materialId)
          .eq("company_id", companyId);

        if (error) throw new Error(error.message);

        setOwnMaterials((previous) =>
          previous.filter(
            (material) => material.id !== currentDialog.materialId
          )
        );

        setDialog(null);
      }
    } catch (err) {
      setDialog({
        type: "message",
        title: "Não foi possível concluir",
        message:
          err instanceof Error
            ? err.message
            : "Ocorreu um erro inesperado. Tente novamente.",
      });
    } finally {
      setDialogLoading(false);
      setUpdatingInterestId(null);
      setDeletingMaterialId(null);
    }
  }


  const menuClass = (tab: string) =>
    `flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ${activeTab === tab
      ? "bg-[#E9F3ED] font-semibold text-[#153D32]"
      : "text-[#718078] hover:bg-[#F6F8F6]"
    }`;


  const pageTitle =
    activeTab === "overview"
      ? "Visão geral"
      : activeTab === "materials"
        ? "Meus materiais"
        : activeTab === "explore"
          ? "Explorar materiais"
          : activeTab === "new-material"
            ? "Cadastrar material"
            : activeTab === "matches"
              ? "Negociações"
              : activeTab === "companies"
                ? "Minha empresa"
                : "Configurações";

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("pt-BR");

  const filteredMaterials = exploreMaterials.filter((material) => {
    const matchesCategory =
      selectedCategory === "Todas" ||
      material.category === selectedCategory;

    const searchableText = [
      material.material_name,
      material.category,
      material.subcategory,
      material.description,
      material.city,
      material.state,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("pt-BR");

    const matchesSearch =
      !normalizedSearch || searchableText.includes(normalizedSearch);

    return matchesCategory && matchesSearch;
  });

  const availableCategories = Array.from(
    new Set(
      exploreMaterials
        .map((material) => material.category)
        .filter((category): category is string => Boolean(category))
    )
  ).sort((a, b) => a.localeCompare(b, "pt-BR"));

  function getInterestLabel(status: string | undefined) {
    switch (status) {
      case "pending":
        return "Interesse enviado";
      case "accepted":
        return "Interesse aceito";
      case "rejected":
        return "Interesse recusado";
      case "cancelled":
        return "Interesse cancelado";
      default:
        return "Tenho interesse";
    }
  }


  const dialogTitle =
    dialog?.type === "interest"
      ? dialog.status === "accepted"
        ? "Aceitar interesse?"
        : "Recusar interesse?"
      : dialog?.type === "cancelNegotiation"
        ? "Cancelar negociação?"
        : dialog?.type === "delete"
          ? "Excluir material?"
          : dialog?.type === "message"
            ? dialog.title
            : "";



  const dialogDescription =
    dialog?.type === "interest"
      ? dialog.status === "accepted"
        ? "Ao aceitar, a outra empresa será informada de que pode entrar em contato com você para combinar preço, transporte e retirada."
        : "Tem certeza de que deseja recusar este interesse? A outra empresa verá que a solicitação foi recusada."
      : dialog?.type === "cancelNegotiation"
        ? "Tem certeza de que deseja cancelar esta negociação? O material voltará a ficar disponível no catálogo para receber novos interesses. A negociação atual será encerrada."
        : dialog?.type === "delete"
          ? "Essa ação não poderá ser desfeita. O material será removido da lista da sua empresa."
          : dialog?.type === "message"
            ? dialog.message
            : "";



  const dialogConfirmLabel =
    dialog?.type === "interest"
      ? dialog.status === "accepted"
        ? "Sim, aceitar"
        : "Sim, recusar"
      : dialog?.type === "cancelNegotiation"
        ? "Sim, cancelar negociação"
        : dialog?.type === "delete"
          ? "Sim, excluir"
          : "Entendi";



  const dialogIsDestructive =
    dialog?.type === "delete" ||
    dialog?.type === "cancelNegotiation" ||
    (dialog?.type === "interest" && dialog.status === "rejected");


  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#172B24]">
      {/* JANELA PERSONALIZADA DA ECOMATCH */}

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#10251D]/50 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!dialogLoading) setDialog(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5EBE6] bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E5EBE6] px-6 py-5">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${dialogIsDestructive
                    ? "bg-red-50 text-red-600"
                    : dialog.type === "message"
                      ? "bg-amber-50 text-amber-600"
                      : "bg-[#E9F3ED] text-[#27845B]"
                    }`}
                >
                  {dialog.type === "delete" ? (
                    <Trash2 size={21} />
                  ) : dialog.type === "message" ? (
                    <Bell size={21} />
                  ) : dialog.type === "cancelNegotiation" ? (
                    <X size={21} />
                  ) : dialog.type === "interest" &&
                    dialog.status === "rejected" ? (
                    <X size={21} />
                  ) : (
                    <Check size={21} />
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#27845B]">
                    EcoMatch
                  </p>
                  <h2
                    id="dialog-title"
                    className="mt-0.5 text-lg font-bold text-[#153D32]"
                  >
                    {dialogTitle}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setDialog(null)}
                disabled={dialogLoading}
                className="rounded-lg p-2 text-[#9AA69E] transition hover:bg-[#F6F8F6] hover:text-[#153D32] disabled:opacity-50"
              >
                <X size={19} />
              </button>
            </div>

            <div className="px-6 py-5">
              <p className="text-sm leading-6 text-[#718078]">
                {dialogDescription}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-[#E5EBE6] bg-[#FAFBFA] px-6 py-4 sm:flex-row sm:justify-end">
              {dialog.type !== "message" && (
                <button
                  type="button"
                  onClick={() => setDialog(null)}
                  disabled={dialogLoading}
                  className="h-11 rounded-xl border border-[#E5EBE6] bg-white px-5 text-sm font-semibold text-[#718078] transition hover:bg-[#F6F8F6] disabled:opacity-50"
                >
                  Cancelar
                </button>
              )}

              <button
                type="button"
                onClick={confirmDialogAction}
                disabled={dialogLoading}
                className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${dialogIsDestructive
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-[#153D32] hover:bg-[#205442]"
                  }`}
              >
                {dialogLoading && (
                  <Loader2 size={16} className="animate-spin" />
                )}
                {dialogLoading ? "Aguarde..." : dialogConfirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}


      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[250px] flex-col border-r border-[#E5EBE6] bg-white lg:flex">
        <div className="flex h-[76px] items-center gap-3 border-b border-[#E5EBE6] px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#153D32] text-white">
            <Recycle size={23} />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#153D32]">
              EcoMatch
            </h1>
            <p className="text-[10px] font-medium uppercase tracking-[2px] text-[#718078]">
              Circular Economy
            </p>
          </div>
        </div>

        <div className="px-4 py-6">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[1.5px] text-[#9AA69E]">
            Menu principal
          </p>

          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab("overview")}
              className={menuClass("overview")}
            >
              <LayoutDashboard size={19} />
              Visão geral
            </button>

            <button
              onClick={() => setActiveTab("materials")}
              className={menuClass("materials")}
            >
              <Package size={19} />
              Meus materiais
            </button>

            <button
              onClick={() => setActiveTab("explore")}
              className={menuClass("explore")}
            >
              <Search size={19} />
              Explorar materiais
            </button>

            <button
              onClick={() => setActiveTab("new-material")}
              className={menuClass("new-material")}
            >
              <Plus size={19} />
              Cadastrar material
            </button>

            <button
              onClick={() => setActiveTab("matches")}
              className={menuClass("matches")}
            >
              <ArrowLeftRight size={19} />
              Negociações
            </button>

            <button
              onClick={() => setActiveTab("companies")}
              className={menuClass("companies")}
            >
              <Building2 size={19} />
              Minha empresa
            </button>
          </nav>

          <p className="mb-3 mt-9 px-3 text-[10px] font-semibold uppercase tracking-[1.5px] text-[#9AA69E]">
            Sistema
          </p>

          <nav>
            <button
              onClick={() => setActiveTab("settings")}
              className={menuClass("settings")}
            >
              <Settings size={19} />
              Configurações
            </button>
          </nav>
        </div>

        <div className="mt-auto border-t border-[#E5EBE6] p-4">
          <div className="rounded-xl bg-[#F6F8F6] p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DDECE2] text-[#27845B]">
                <Recycle size={17} />
              </div>

              <div>
                <p className="text-xs font-semibold text-[#153D32]">
                  EcoMatch
                </p>
                <p className="text-[10px] text-[#718078]">
                  Plataforma de economia circular
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main className="lg:pl-[250px]">
        <header className="sticky top-0 z-10 flex h-[76px] items-center justify-between border-b border-[#E5EBE6] bg-white/95 px-5 backdrop-blur md:px-9">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#153D32] text-white lg:hidden">
              <Recycle size={20} />
            </div>

            <div>
              <p className="text-xs text-[#718078]">Plataforma /</p>
              <h2 className="text-sm font-semibold">{pageTitle}</h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              aria-label="Pesquisar"
              onClick={() => setActiveTab("explore")}
              className="hidden h-10 w-10 items-center justify-center rounded-xl text-[#718078] hover:bg-[#F6F8F6] sm:flex"
            >
              <Search size={19} />
            </button>

            <button
              aria-label="Notificações"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl text-[#718078] hover:bg-[#F6F8F6]"
            >
              <Bell size={19} />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#27845B]" />
            </button>

            <div className="hidden h-8 w-px bg-[#E5EBE6] sm:block" />

            <button className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[#F6F8F6]">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#153D32] text-xs font-bold text-white">
                EM
              </div>
              <span className="hidden text-sm font-medium sm:block">
                Minha conta
              </span>
              <ChevronDown
                size={15}
                className="hidden text-[#718078] sm:block"
              />
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] p-5 md:p-9">
          {activeTab === "new-material" && (
            <MaterialForm companyId={companyId} />
          )}

          {/* VISÃO GERAL */}
          {activeTab === "overview" && (
            <>
              <section className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div>
                  <p className="mb-2 text-sm font-medium text-[#27845B]">
                    PAINEL DE CONTROLE
                  </p>
                  <h1 className="text-2xl font-bold tracking-tight text-[#153D32] md:text-3xl">
                    Visão geral
                  </h1>
                  <p className="mt-2 text-sm text-[#718078]">
                    Acompanhe os indicadores e as oportunidades da economia
                    circular.
                  </p>
                </div>

                <button
                  onClick={() => setActiveTab("new-material")}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#153D32] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#205442]"
                >
                  <Plus size={18} />
                  Novo material
                </button>
              </section>

              {hasDatabaseError && (
                <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  Alguns dados não puderam ser carregados. Verifique as
                  permissões de leitura das tabelas no Supabase.
                </div>
              )}

              <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {stats.map((stat) => {
                  const Icon = iconMap[stat.icon as keyof typeof iconMap];

                  return (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-[#E5EBE6] bg-white p-5 shadow-[0_2px_8px_rgba(21,61,50,0.025)]"
                    >
                      <div className="mb-5 flex items-center justify-between">
                        <span className="text-sm font-medium text-[#718078]">
                          {stat.label}
                        </span>
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.color}`}
                        >
                          {Icon && <Icon size={20} />}
                        </div>
                      </div>

                      <p className="text-2xl font-bold tracking-tight text-[#153D32]">
                        {stat.value}
                      </p>
                      <p className="mt-2 text-xs text-[#9AA69E]">
                        {stat.description}
                      </p>
                    </div>
                  );
                })}
              </section>

              <section className="mb-8 grid grid-cols-1 gap-5 xl:grid-cols-3">
                <div className="relative overflow-hidden rounded-2xl bg-[#153D32] p-7 text-white xl:col-span-2">
                  <div className="relative z-10 max-w-lg">
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-[#D5EBDD]">
                      <Leaf size={14} />
                      Economia circular em movimento
                    </div>

                    <h2 className="text-2xl font-bold leading-tight md:text-3xl">
                      Transforme resíduos em novas oportunidades.
                    </h2>

                    <p className="mt-3 max-w-md text-sm leading-6 text-white/70">
                      Conecte empresas, aproveite materiais e gere valor por
                      meio de conexões inteligentes.
                    </p>

                    <button
                      onClick={() => setActiveTab("explore")}
                      className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[#153D32] transition hover:bg-[#E9F3ED]"
                    >
                      Explorar materiais
                      <ArrowUpRight size={17} />
                    </button>
                  </div>

                  <div className="absolute -right-12 -top-20 h-72 w-72 rounded-full border-[35px] border-white/5" />
                  <div className="absolute -bottom-32 right-20 h-72 w-72 rounded-full border-[35px] border-white/5" />

                  <Recycle
                    className="absolute bottom-5 right-8 hidden text-white/[0.08] md:block"
                    size={180}
                    strokeWidth={1}
                  />
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-[#E5EBE6] bg-white p-6">
                  <div>
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#E9F3ED] text-[#27845B]">
                      <Activity size={22} />
                    </div>
                    <h3 className="text-base font-semibold text-[#153D32]">
                      Atividade da plataforma
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[#718078]">
                      Indicadores atualizados diretamente a partir dos
                      registros disponíveis no banco de dados.
                    </p>
                  </div>

                  <div className="mt-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#E5EBE6] pb-3">
                      <span className="text-sm text-[#718078]">Empresas</span>
                      <span className="text-sm font-semibold">
                        {companiesCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#E5EBE6] pb-3">
                      <span className="text-sm text-[#718078]">Materiais</span>
                      <span className="text-sm font-semibold">
                        {materialsCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-[#718078]">
                        Negociações
                      </span>
                      <span className="text-sm font-semibold">
                        {matchesCount}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border border-[#E5EBE6] bg-white">
                <div className="flex flex-col justify-between gap-3 border-b border-[#E5EBE6] p-5 sm:flex-row sm:items-center sm:px-6">
                  <div>
                    <h2 className="font-semibold text-[#153D32]">
                      Materiais recentes
                    </h2>
                    <p className="mt-1 text-xs text-[#9AA69E]">
                      Últimos materiais cadastrados pela sua empresa
                    </p>
                  </div>

                  <button
                    onClick={() => setActiveTab("materials")}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#27845B] hover:text-[#153D32]"
                  >
                    Ver todos
                    <ArrowUpRight size={16} />
                  </button>
                </div>

                {recentError ? (
                  <div className="p-8 text-center text-sm text-amber-700">
                    Não foi possível carregar os materiais. Verifique as
                    permissões de acesso à tabela.
                  </div>
                ) : recentMaterials.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-12 text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9F3ED] text-[#27845B]">
                      <Package size={26} />
                    </div>
                    <h3 className="font-semibold text-[#153D32]">
                      Nenhum material cadastrado ainda
                    </h3>
                    <p className="mt-2 max-w-sm text-sm text-[#718078]">
                      Quando sua empresa cadastrar materiais, eles aparecerão
                      nesta lista.
                    </p>
                    <button
                      onClick={() => setActiveTab("new-material")}
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#153D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#205442]"
                    >
                      <Plus size={16} />
                      Cadastrar primeiro material
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-[#E5EBE6] bg-[#FAFBFA]">
                          <th className="px-6 py-3 text-xs font-semibold text-[#718078]">
                            Material
                          </th>
                          <th className="px-6 py-3 text-xs font-semibold text-[#718078]">
                            Categoria
                          </th>
                          <th className="px-6 py-3 text-xs font-semibold text-[#718078]">
                            Quantidade
                          </th>
                          <th className="px-6 py-3 text-xs font-semibold text-[#718078]">
                            Status
                          </th>
                          <th className="px-6 py-3 text-xs font-semibold text-[#718078]">
                            Cadastro
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentMaterials.map((material) => (
                          <tr
                            key={material.id}
                            className="border-b border-[#F0F3F0] last:border-0 hover:bg-[#FAFBFA]"
                          >
                            <td className="px-6 py-4 text-sm font-semibold text-[#153D32]">
                              {material.material_name ?? "Material sem nome"}
                            </td>
                            <td className="px-6 py-4 text-sm text-[#718078]">
                              {material.category ?? "—"}
                            </td>
                            <td className="px-6 py-4 text-sm font-medium text-[#153D32]">
                              {formatWeight(material.quantity_kg)}
                            </td>
                            <td className="px-6 py-4 text-xs">
                              {material.publication_status === "published"
                                ? "Publicado"
                                : material.publication_status === "paused"
                                  ? "Pausado"
                                  : material.publication_status === "draft"
                                    ? "Rascunho"
                                    : material.publication_status ??
                                    material.status ??
                                    "—"}
                            </td>
                            <td className="px-6 py-4 text-xs text-[#718078]">
                              {formatDate(material.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* MEUS MATERIAIS */}
          {activeTab === "materials" && (
            <section>
              <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="mb-2 text-sm font-medium text-[#27845B]">
                    GERENCIAMENTO
                  </p>
                  <h1 className="text-2xl font-bold text-[#153D32]">
                    Meus materiais
                  </h1>
                  <p className="mt-2 text-sm text-[#718078]">
                    Gerencie os materiais disponibilizados pela sua empresa.
                  </p>
                </div>

                <button
                  onClick={() => setActiveTab("new-material")}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#153D32] px-5 text-sm font-semibold text-white transition hover:bg-[#205442]"
                >
                  <Plus size={18} />
                  Cadastrar material
                </button>
              </div>

              <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm text-[#718078]">Total de materiais</p>
                  <p className="mt-2 text-2xl font-bold text-[#153D32]">
                    {ownMaterials.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm text-[#718078]">Publicados</p>
                  <p className="mt-2 text-2xl font-bold text-[#27845B]">
                    {
                      ownMaterials.filter(
                        (material) =>
                          material.publication_status === "published"
                      ).length
                    }
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm text-[#718078]">Rascunhos</p>
                  <p className="mt-2 text-2xl font-bold text-[#718078]">
                    {
                      ownMaterials.filter(
                        (material) =>
                          material.publication_status === "draft"
                      ).length
                    }
                  </p>
                </div>
              </div>

              {loadingOwnMaterials ? (
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-12 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-[#27845B]"
                    size={28}
                  />
                  <p className="mt-3 text-sm text-[#718078]">
                    Carregando seus materiais...
                  </p>
                </div>
              ) : ownMaterialsError ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                  {ownMaterialsError}
                </div>
              ) : ownMaterials.length === 0 ? (
                <div className="rounded-2xl border border-[#E5EBE6] bg-white px-6 py-14 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9F3ED] text-[#27845B]">
                    <Package size={27} />
                  </div>
                  <h3 className="font-semibold text-[#153D32]">
                    Você ainda não cadastrou materiais
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm text-[#718078]">
                    Cadastre seu primeiro material para começar a encontrar
                    oportunidades de economia circular.
                  </p>
                  <button
                    onClick={() => setActiveTab("new-material")}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#153D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#205442]"
                  >
                    <Plus size={17} />
                    Cadastrar material
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {ownMaterials.map((material) => (
                    <article
                      key={material.id}
                      className="overflow-hidden rounded-2xl border border-[#E5EBE6] bg-white shadow-sm"
                    >
                      <div className="flex flex-col gap-5 p-5 md:flex-row">
                        <div className="h-44 w-full shrink-0 overflow-hidden rounded-xl bg-[#F0F4F0] md:h-36 md:w-44">
                          {material.image_urls?.[0] ? (
                            <img
                              src={material.image_urls[0]}
                              alt={material.material_name ?? "Foto do material"}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#9AA69E]">
                              <Package size={38} />
                            </div>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#E9F3ED] px-3 py-1 text-xs font-semibold text-[#27845B]">
                                {material.category ?? "Sem categoria"}
                              </span>
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-semibold ${material.publication_status === "published"
                                  ? "bg-green-50 text-green-700"
                                  : material.publication_status === "paused"
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-gray-100 text-gray-600"
                                  }`}
                              >
                                {material.publication_status === "published"
                                  ? "Publicado"
                                  : material.publication_status === "paused"
                                    ? "Pausado"
                                    : "Rascunho"}
                              </span>
                            </div>

                            <h3 className="mt-3 text-lg font-bold text-[#153D32]">
                              {material.material_name ?? "Material sem nome"}
                            </h3>

                            {material.subcategory && (
                              <p className="mt-1 text-sm text-[#718078]">
                                {material.subcategory}
                              </p>
                            )}

                            <p className="mt-2 line-clamp-2 text-sm text-[#718078]">
                              {material.description ||
                                "Sem descrição cadastrada."}
                            </p>
                          </div>

                          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                            <div className="flex flex-wrap gap-x-6 gap-y-2">
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Quantidade
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {formatWeight(material.quantity_kg)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Negociação
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {material.pricing_type === "free"
                                    ? "Gratuito"
                                    : material.pricing_type === "negotiable"
                                      ? "Negociável"
                                      : material.price != null
                                        ? formatPrice(material.price)
                                        : "A combinar"}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Localização
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {[material.city, material.state]
                                    .filter(Boolean)
                                    .join(" / ") || "Não informada"}
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => deleteMaterial(material.id)}
                              disabled={deletingMaterialId === material.id}
                              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {deletingMaterialId === material.id ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <Trash2 size={15} />
                              )}
                              Excluir
                            </button>
                          </div>
                        </div>
                      </div>

                      {material.image_urls &&
                        material.image_urls.length > 1 && (
                          <div className="border-t border-[#E5EBE6] bg-[#FAFBFA] px-5 py-3">
                            <p className="text-xs text-[#718078]">
                              {material.image_urls.length} fotos cadastradas
                            </p>
                          </div>
                        )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* EXPLORAR MATERIAIS */}
          {activeTab === "explore" && (
            <section>
              <div className="mb-7">
                <p className="mb-2 text-sm font-medium text-[#27845B]">
                  OPORTUNIDADES
                </p>
                <h1 className="text-2xl font-bold text-[#153D32]">
                  Explorar materiais
                </h1>
                <p className="mt-2 text-sm text-[#718078]">
                  Encontre materiais disponibilizados por outras empresas e
                  descubra novas oportunidades de economia circular.
                </p>
              </div>

              <div className="mb-6 rounded-2xl border border-[#E5EBE6] bg-white p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_250px]">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[#718078]">
                      Buscar materiais
                    </label>
                    <div className="flex h-11 items-center gap-3 rounded-xl border border-[#E5EBE6] px-3">
                      <Search size={18} className="text-[#9AA69E]" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Nome, categoria ou localização..."
                        className="h-full w-full bg-transparent text-sm outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[#718078]">
                      Categoria
                    </label>
                    <select
                      value={selectedCategory}
                      onChange={(event) =>
                        setSelectedCategory(event.target.value)
                      }
                      className="h-11 w-full rounded-xl border border-[#E5EBE6] bg-white px-3 text-sm outline-none focus:border-[#27845B]"
                    >
                      <option value="Todas">Todas as categorias</option>
                      {availableCategories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {loadingExplore ? (
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-12 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-[#27845B]"
                    size={28}
                  />
                  <p className="mt-3 text-sm text-[#718078]">
                    Buscando oportunidades...
                  </p>
                </div>
              ) : exploreError ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                  {exploreError}
                </div>
              ) : (
                <>
                  {interestError && (
                    <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {interestError}
                    </div>
                  )}

                  <div className="mb-5 flex items-center justify-between">
                    <p className="text-sm text-[#718078]">
                      <strong className="text-[#153D32]">
                        {filteredMaterials.length}
                      </strong>{" "}
                      {filteredMaterials.length === 1
                        ? "material encontrado"
                        : "materiais encontrados"}
                    </p>
                  </div>

                  {filteredMaterials.length === 0 ? (
                    <div className="rounded-2xl border border-[#E5EBE6] bg-white px-6 py-14 text-center">
                      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9F3ED] text-[#27845B]">
                        <Package size={27} />
                      </div>
                      <h3 className="font-semibold text-[#153D32]">
                        Nenhum material encontrado
                      </h3>
                      <p className="mx-auto mt-2 max-w-sm text-sm text-[#718078]">
                        Não encontramos materiais com esses critérios. Tente
                        alterar sua busca ou selecionar outra categoria.
                      </p>
                      <button
                        onClick={() => {
                          setSearchTerm("");
                          setSelectedCategory("Todas");
                        }}
                        className="mt-5 rounded-xl bg-[#153D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#205442]"
                      >
                        Limpar filtros
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                      {filteredMaterials.map((material) => {
                        const interestStatus = interestStatuses[material.id];
                        const isSubmitting =
                          interestSubmittingId === material.id;
                        const alreadyInterested = Boolean(interestStatus);

                        return (
                          <article
                            key={material.id}
                            className="overflow-hidden rounded-2xl border border-[#E5EBE6] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                          >
                            <div className="relative h-48 bg-[#F0F4F0]">
                              {material.image_urls?.[0] ? (
                                <img
                                  src={material.image_urls[0]}
                                  alt={
                                    material.material_name ?? "Foto do material"
                                  }
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-[#9AA69E]">
                                  <Package size={42} />
                                </div>
                              )}
                              <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#27845B] shadow-sm">
                                {material.category ?? "Sem categoria"}
                              </span>
                            </div>

                            <div className="p-5">
                              <h3 className="text-lg font-bold text-[#153D32]">
                                {material.material_name ?? "Material sem nome"}
                              </h3>

                              {material.subcategory && (
                                <p className="mt-1 text-sm text-[#718078]">
                                  {material.subcategory}
                                </p>
                              )}

                              <p className="mt-3 line-clamp-3 min-h-[60px] text-sm leading-5 text-[#718078]">
                                {material.description ||
                                  "Nenhuma descrição informada."}
                              </p>

                              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#E5EBE6] pt-4">
                                <div>
                                  <p className="text-xs text-[#9AA69E]">
                                    Quantidade
                                  </p>
                                  <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                    {formatWeight(material.quantity_kg)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-xs text-[#9AA69E]">
                                    Condição
                                  </p>
                                  <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                    {material.pricing_type === "free"
                                      ? "Gratuito"
                                      : material.pricing_type === "negotiable"
                                        ? "Preço negociável"
                                        : formatPrice(material.price)}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-4 flex items-center gap-2 text-sm text-[#718078]">
                                <Building2 size={16} />
                                <span>
                                  {[material.city, material.state]
                                    .filter(Boolean)
                                    .join(" / ") || "Localização não informada"}
                                </span>
                              </div>

                              <div className="mt-5 border-t border-[#E5EBE6] pt-4">
                                <button
                                  onClick={() => handleInterest(material)}
                                  disabled={isSubmitting || alreadyInterested}
                                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${alreadyInterested
                                    ? "cursor-default bg-[#F0F4F0] text-[#718078]"
                                    : "bg-[#153D32] text-white hover:bg-[#205442] disabled:cursor-not-allowed disabled:opacity-60"
                                    }`}
                                >
                                  {isSubmitting ? (
                                    <>
                                      <Loader2
                                        size={17}
                                        className="animate-spin"
                                      />
                                      Enviando...
                                    </>
                                  ) : (
                                    <>
                                      {getInterestLabel(interestStatus)}
                                      {alreadyInterested ? (
                                        <Package size={17} />
                                      ) : (
                                        <ArrowUpRight size={17} />
                                      )}
                                    </>
                                  )}
                                </button>

                                {interestStatus === "pending" && (
                                  <p className="mt-2 text-center text-[11px] text-[#27845B]">
                                    Seu interesse foi registrado.
                                  </p>
                                )}
                                {interestStatus === "accepted" && (
                                  <p className="mt-2 text-center text-[11px] text-[#27845B]">
                                    A empresa aceitou seu interesse.
                                  </p>
                                )}
                                {interestStatus === "rejected" && (
                                  <p className="mt-2 text-center text-[11px] text-[#9AA69E]">
                                    A empresa recusou seu interesse.
                                  </p>
                                )}
                                {interestStatus === "cancelled" && (
                                  <p className="mt-2 text-center text-[11px] text-[#9AA69E]">
                                    Este interesse foi cancelado.
                                  </p>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* NEGOCIAÇÕES */}
          {activeTab === "matches" && (
            <section>
              <div className="mb-7">
                <p className="mb-2 text-sm font-medium text-[#27845B]">
                  CONEXÕES COM EMPRESAS
                </p>
                <h1 className="text-2xl font-bold text-[#153D32]">
                  Negociações
                </h1>
                <p className="mt-2 text-sm text-[#718078]">
                  Acompanhe os interesses recebidos e os materiais nos quais
                  sua empresa demonstrou interesse.
                </p>
              </div>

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

              <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm text-[#718078]">
                    Interesses recebidos
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#153D32]">
                    {
                      negotiations.filter(
                        (item) => item.seller_company_id === companyId
                      ).length
                    }
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm text-[#718078]">
                    Interesses enviados
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#153D32]">
                    {
                      negotiations.filter(
                        (item) => item.buyer_company_id === companyId
                      ).length
                    }
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-5">
                  <p className="text-sm text-[#718078]">Pendentes</p>
                  <p className="mt-2 text-2xl font-bold text-amber-600">
                    {
                      negotiations.filter(
                        (item) => item.status === "pending"
                      ).length
                    }
                  </p>
                </div>
              </div>

              <div className="mb-6 flex flex-wrap gap-2">
                <button
                  onClick={() => setNegotiationFilter("received")}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${negotiationFilter === "received"
                    ? "bg-[#153D32] text-white"
                    : "border border-[#E5EBE6] bg-white text-[#718078] hover:bg-[#F6F8F6]"
                    }`}
                >
                  Recebidos
                </button>
                <button
                  onClick={() => setNegotiationFilter("sent")}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${negotiationFilter === "sent"
                    ? "bg-[#153D32] text-white"
                    : "border border-[#E5EBE6] bg-white text-[#718078] hover:bg-[#F6F8F6]"
                    }`}
                >
                  Enviados
                </button>
              </div>

              {loadingNegotiations ? (
                <div className="rounded-2xl border border-[#E5EBE6] bg-white p-12 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-[#27845B]"
                    size={28}
                  />
                  <p className="mt-3 text-sm text-[#718078]">
                    Carregando negociações...
                  </p>
                </div>
              ) : negotiationsError ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                  {negotiationsError}
                </div>
              ) : (
                (() => {
                  const visibleNegotiations = negotiations.filter((item) =>
                    negotiationFilter === "received"
                      ? item.seller_company_id === companyId
                      : item.buyer_company_id === companyId
                  );

                  if (visibleNegotiations.length === 0) {
                    return (
                      <div className="rounded-2xl border border-[#E5EBE6] bg-white px-6 py-14 text-center">
                        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9F3ED] text-[#27845B]">
                          <ArrowLeftRight size={27} />
                        </div>
                        <h3 className="font-semibold text-[#153D32]">
                          {negotiationFilter === "received"
                            ? "Nenhum interesse recebido"
                            : "Nenhum interesse enviado"}
                        </h3>
                        <p className="mx-auto mt-2 max-w-md text-sm text-[#718078]">
                          {negotiationFilter === "received"
                            ? "Quando outra empresa demonstrar interesse nos materiais publicados pela sua empresa, a solicitação aparecerá aqui."
                            : "Quando sua empresa demonstrar interesse em materiais de outras empresas, as solicitações aparecerão aqui."}
                        </p>
                        {negotiationFilter === "sent" && (
                          <button
                            onClick={() => setActiveTab("explore")}
                            className="mt-5 rounded-xl bg-[#153D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#205442]"
                          >
                            Explorar materiais
                          </button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-4">
                      {visibleNegotiations.map((item) => {
                        const isReceived =
                          item.seller_company_id === companyId;

                        const otherCompany = isReceived
                          ? item.buyer
                          : item.seller;

                        const companyName =
                          otherCompany?.trade_name ||
                          otherCompany?.company_name ||
                          "Empresa";

                        const statusInfo = statusLabels[item.status] ?? {
                          label: item.status,
                          style: "bg-gray-100 text-gray-600",
                        };

                        const isUpdating = updatingInterestId === item.id;

                        const whatsappUrl = getWhatsAppUrl(
                          otherCompany?.phone,
                          item.material?.material_name || "material"
                        );

                        return (
                          <article
                            key={item.id}
                            className="rounded-2xl border border-[#E5EBE6] bg-white p-5 shadow-sm"
                          >
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                              <div>
                                <span className="rounded-full bg-[#E9F3ED] px-3 py-1 text-xs font-semibold text-[#27845B]">
                                  {isReceived
                                    ? "Interesse recebido"
                                    : "Interesse enviado"}
                                </span>
                                <h3 className="mt-3 text-lg font-bold text-[#153D32]">
                                  {item.material?.material_name || "Material"}
                                </h3>
                                <p className="mt-1 text-sm text-[#718078]">
                                  {item.material?.category ||
                                    "Categoria não informada"}
                                </p>
                              </div>

                              <span
                                className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${statusInfo.style}`}
                              >
                                {statusInfo.label}
                              </span>
                            </div>

                            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E5EBE6] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Empresa
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {companyName}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Quantidade
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {formatWeight(
                                    item.material?.quantity_kg ?? null
                                  )}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Condição
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {item.material?.pricing_type === "free"
                                    ? "Gratuito"
                                    : item.material?.pricing_type ===
                                      "negotiable"
                                      ? "Preço negociável"
                                      : formatPrice(
                                        item.material?.price ?? null
                                      )}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#9AA69E]">
                                  Data da solicitação
                                </p>
                                <p className="mt-1 text-sm font-semibold text-[#153D32]">
                                  {formatDate(item.created_at)}
                                </p>
                              </div>
                            </div>

                            <div className="mt-4 flex items-center gap-2 text-sm text-[#718078]">
                              <Building2 size={16} />
                              {[
                                item.material?.city,
                                item.material?.state,
                              ]
                                .filter(Boolean)
                                .join(" / ") || "Localização não informada"}
                            </div>

                            {item.message && (
                              <div className="mt-4 rounded-xl bg-[#F6F8F6] p-4">
                                <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#718078]">
                                  <MessageSquare size={14} />
                                  Mensagem
                                </p>
                                <p className="text-sm text-[#153D32]">
                                  {item.message}
                                </p>
                              </div>
                            )}

                            {otherCompany?.email && (
                              <p className="mt-4 text-sm text-[#718078]">
                                E-mail:{" "}
                                <span className="font-medium text-[#153D32]">
                                  {otherCompany.email}
                                </span>
                              </p>
                            )}

                            {otherCompany?.phone && (
                              <p className="mt-1 text-sm text-[#718078]">
                                Telefone:{" "}
                                <span className="font-medium text-[#153D32]">
                                  {otherCompany.phone}
                                </span>
                              </p>
                            )}

                            {isReceived && item.status === "pending" && (
                              <div className="mt-5 flex flex-wrap gap-3 border-t border-[#E5EBE6] pt-4">
                                <button
                                  onClick={() =>
                                    updateInterestStatus(item.id, "accepted")
                                  }
                                  disabled={isUpdating}
                                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#153D32] px-4 text-sm font-semibold text-white hover:bg-[#205442] disabled:opacity-50"
                                >
                                  {isUpdating ? (
                                    <Loader2
                                      size={16}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <Check size={16} />
                                  )}
                                  Aceitar interesse
                                </button>

                                <button
                                  onClick={() =>
                                    updateInterestStatus(item.id, "rejected")
                                  }
                                  disabled={isUpdating}
                                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                                >
                                  {isUpdating ? (
                                    <Loader2
                                      size={16}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <X size={16} />
                                  )}
                                  Recusar
                                </button>
                              </div>
                            )}

                            {isReceived && item.status === "accepted" && (
                              <div className="mt-5 border-t border-[#E5EBE6] pt-4">
                                <div className="mb-4 rounded-xl border border-green-100 bg-green-50 p-4">
                                  <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
                                    <Check size={17} />
                                    Interesse aceito!
                                  </div>
                                  <p className="mt-1 text-sm leading-5 text-green-700">
                                    Agora vocês podem conversar diretamente
                                    para combinar preço, transporte e retirada
                                    do material.
                                  </p>
                                </div>

                                {whatsappUrl ? (
                                  <a
                                    href={whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white transition hover:bg-[#1EBE5D]"
                                  >
                                    <MessageCircle size={18} />
                                    Conversar pelo WhatsApp
                                    <ArrowUpRight size={16} />
                                  </a>
                                ) : (
                                  <p className="rounded-xl bg-[#F6F8F6] p-3 text-sm text-[#718078]">
                                    Esta empresa ainda não possui um telefone
                                    válido cadastrado para contato pelo
                                    WhatsApp.
                                  </p>

                                )}

                                <button
                                  onClick={() =>
                                    cancelNegotiation(item.material_id)
                                  }
                                  className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-red-200 px-5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                                >
                                  <X size={17} />
                                  Cancelar negociação
                                </button>

                              </div>
                            )}

                            {!isReceived && item.status === "pending" && (
                              <p className="mt-4 border-t border-[#E5EBE6] pt-4 text-sm text-[#718078]">
                                Aguardando resposta da empresa fornecedora.
                              </p>
                            )}

                            {!isReceived && item.status === "accepted" && (
                              <div className="mt-5 border-t border-[#E5EBE6] pt-4">
                                <div className="mb-4 rounded-xl border border-green-100 bg-green-50 p-4">
                                  <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
                                    <Check size={17} />
                                    Seu interesse foi aceito!
                                  </div>
                                  <p className="mt-1 text-sm leading-5 text-green-700">
                                    A empresa fornecedora aceitou seu
                                    interesse. Entre em contato para combinar
                                    os detalhes da negociação.
                                  </p>
                                </div>

                                {whatsappUrl ? (
                                  <a
                                    href={whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white transition hover:bg-[#1EBE5D]"
                                  >
                                    <MessageCircle size={18} />
                                    Conversar pelo WhatsApp
                                    <ArrowUpRight size={16} />
                                  </a>
                                ) : (
                                  <p className="rounded-xl bg-[#F6F8F6] p-3 text-sm text-[#718078]">
                                    Esta empresa ainda não possui um telefone
                                    válido cadastrado para contato pelo
                                    WhatsApp.
                                  </p>
                                )}
                              </div>
                            )}

                            {item.status === "rejected" && (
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
                          </article>
                        );
                      })}
                    </div>
                  );
                })()
              )}
                </>
              )}
            </section>
          )}

          {/* MINHA EMPRESA */}
          {activeTab === "companies" && (
            <section className="rounded-2xl border border-[#E5EBE6] bg-white p-7">
              <h1 className="text-2xl font-bold text-[#153D32]">
                Minha empresa
              </h1>
              <p className="mt-2 text-sm text-[#718078]">
                Área de gerenciamento dos dados cadastrais da sua empresa.
              </p>
            </section>
          )}

          {/* CONFIGURAÇÕES */}
          {activeTab === "settings" && (
            <section className="rounded-2xl border border-[#E5EBE6] bg-white p-7">
              <h1 className="text-2xl font-bold text-[#153D32]">
                Configurações
              </h1>
              <p className="mt-2 text-sm text-[#718078]">
                Configurações da conta e da empresa.
              </p>
            </section>
          )}

          <footer className="flex flex-col justify-between gap-2 py-7 text-xs text-[#9AA69E] sm:flex-row">
            <p>EcoMatch © 2026 — Economia circular inteligente.</p>
            <p className="flex items-center gap-1">
              <Clock3 size={13} />
              Dados consultados diretamente no Supabase
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}
