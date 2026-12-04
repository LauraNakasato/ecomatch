
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardContent from "./dashboard-content";

export const instant = false;

type Props = {
  params: Promise<{
    companyId: string;
  }>;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export default async function DashboardPage({ params }: Props) {
  await connection();

  const { companyId } = await params;

  if (!companyId) {
    notFound();
  }

  const supabase = await createClient();

  // Identifica o usuário autenticado nesta janela.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    console.error("USUÁRIO NÃO AUTENTICADO:", authError?.message);
    redirect("/login");
  }

  console.log("DEBUG EMPRESA:", {
    companyId,
    userId: user.id,
    email: user.email,
  });

  // Primeiro verifica se a empresa existe.
  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("id, company_name, auth_user_id")
    .eq("id", companyId)
    .maybeSingle();

  if (companyError) {
    console.error("ERRO AO CONSULTAR EMPRESA:", {
      companyId,
      userId: user.id,
      message: companyError.message,
      code: companyError.code,
      details: companyError.details,
    });

    throw new Error("Não foi possível consultar a empresa.");
  }

  if (!company) {
    console.error("EMPRESA NÃO ENCONTRADA:", {
      companyId,
      userId: user.id,
    });

    notFound();
  }

  // Confere se o usuário autenticado é proprietário da empresa.
  if (company.auth_user_id !== user.id) {
    console.error("ACESSO NEGADO À EMPRESA:", {
      companyId,
      companyOwnerId: company.auth_user_id,
      authenticatedUserId: user.id,
      authenticatedEmail: user.email,
    });

    notFound();
  }

  // Busca somente os materiais da empresa atual.
  const [materialsCountResult, recentResult] = await Promise.all([
    supabase
      .from("materials")
      .select("id", { count: "exact", head: true })
      .eq("company_id", company.id),

    supabase
      .from("materials")
      .select(
        "id, material_name, category, quantity_kg, status, publication_status, created_at"
      )
      .eq("company_id", company.id)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  if (materialsCountResult.error) {
    console.error(
      "ERRO AO CONTAR MATERIAIS:",
      materialsCountResult.error.message
    );
  }

  if (recentResult.error) {
    console.error(
      "ERRO AO BUSCAR MATERIAIS:",
      recentResult.error.message
    );
  }

  const materialsCount = materialsCountResult.count ?? 0;

  const stats = [
    {
      label: "Minha empresa",
      value: company.company_name || "Minha empresa",
      icon: "building",
      description: "Sua área empresarial",
      color: "bg-blue-50 text-blue-700",
    },
    {
      label: "Meus materiais",
      value: materialsCountResult.error
        ? "—"
        : formatNumber(materialsCount),
      icon: "package",
      description: "Materiais cadastrados pela empresa",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Matches realizados",
      value: "—",
      icon: "matches",
      description: "Indicador em configuração",
      color: "bg-violet-50 text-violet-700",
    },
    {
      label: "CO₂ economizado",
      value: "—",
      icon: "leaf",
      description: "Indicador em configuração",
      color: "bg-lime-50 text-lime-800",
    },
  ];

  const hasDatabaseError = Boolean(
    materialsCountResult.error || recentResult.error
  );

  return (
    <DashboardContent
      companyId={company.id}
      stats={stats}
      companiesCount={1}
      materialsCount={materialsCount}
      matchesCount={0}
      carbonSaved={0}
      hasDatabaseError={hasDatabaseError}
      recentMaterials={recentResult.data ?? []}
      recentError={Boolean(recentResult.error)}
    />
  );
}
