
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  Mail,
  Recycle,
  ShieldCheck,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      // 1. Realiza o login
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

      if (loginError || !data.user) {
        setError(
          "E-mail ou senha incorretos. Confira seus dados e tente novamente."
        );
        return;
      }

      // 2. Busca a empresa vinculada ao usuário autenticado
      const { data: company, error: companyError } = await supabase
        .from("companies")
        .select("id, company_name")
        .eq("auth_user_id", data.user.id)
        .maybeSingle();

      if (companyError) {
        console.error("Erro ao buscar empresa:", companyError);
        setError(
          "Não foi possível localizar sua empresa. Tente novamente."
        );
        return;
      }

      // 3. Verifica se existe uma empresa vinculada à conta
      if (!company) {
        setError(
          "Não encontramos uma empresa vinculada a esta conta. Verifique seu cadastro empresarial."
        );
        return;
      }

      // 4. Redireciona para o dashboard específico daquela empresa
      router.replace(`/empresa/${company.id}/dashboard`);
      router.refresh();
    } catch (err) {
      console.error("Erro no login:", err);
      setError("Não foi possível conectar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-2">
      <section className="relative hidden min-h-screen overflow-hidden bg-[#153D32] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-40 -top-32 h-[520px] w-[520px] rounded-full border border-white/10" />
        <div className="absolute -right-20 -top-12 h-[360px] w-[360px] rounded-full border border-white/10" />
        <div className="absolute -bottom-48 -left-32 h-[500px] w-[500px] rounded-full border-[45px] border-white/[0.04]" />

        <Link href="/" className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#153D32]">
            <Recycle size={25} />
          </div>
          <div>
            <span className="text-2xl font-bold tracking-tight">
              EcoMatch
            </span>
            <p className="text-[10px] uppercase tracking-[3px] text-white/50">
              Circular Economy
            </p>
          </div>
        </Link>

        <div className="relative z-10 max-w-lg">


          <h1 className="text-5xl font-semibold leading-[1.15] tracking-tight">
            Resíduos de uma empresa.
            <span className="text-[#91C8A5]">
              {" "}Oportunidades para outra.
            </span>
          </h1>

          <p className="mt-6 max-w-md text-base leading-7 text-white/65">
            Entre na EcoMatch e descubra novas oportunidades de negócio,
            conectando sua empresa a uma rede inteligente de economia circular.
          </p>

          <div className="mt-12 grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5">
              <ShieldCheck className="mb-3 text-[#91C8A5]" size={24} />
              <p className="text-sm font-semibold">
                Ambiente empresarial
              </p>
              <p className="mt-1 text-xs text-white/50">
                Acesso protegido à sua conta.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5">
              <Recycle className="mb-3 text-[#91C8A5]" size={24} />
              <p className="text-sm font-semibold">
                Economia circular
              </p>
              <p className="mt-1 text-xs text-white/50">
                Mais valor para seus materiais.
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-white/40">
          EcoMatch © 2026 — Economia circular inteligente.
        </p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-[420px]">
          <Link href="/" className="mb-12 flex items-center gap-2 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#153D32] text-white">
              <Recycle size={22} />
            </div>
            <span className="text-xl font-bold text-[#153D32]">
              EcoMatch
            </span>
          </Link>

          <div className="mb-9">
            <p className="mb-3 text-xs font-bold uppercase tracking-[2px] text-[#27845B]">
              PORTAL EMPRESARIAL
            </p>

            <h2 className="text-3xl font-bold tracking-tight text-[#153D32]">
              Bem-vindo de volta.
            </h2>

            <p className="mt-3 text-sm leading-6 text-[#718078]">
              Acesse sua conta para gerenciar sua empresa e suas oportunidades.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold text-[#34483D]"
              >
                E-mail empresarial
              </label>

              <div className="relative">
                <Mail
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9AA69E]"
                />

                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@empresa.com.br"
                  className="h-13 w-full rounded-xl border border-[#E5EBE6] bg-[#FAFBFA] pl-11 pr-4 text-sm outline-none transition placeholder:text-[#A8B1AB] focus:border-[#27845B] focus:bg-white focus:ring-4 focus:ring-[#27845B]/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-[#34483D]"
              >
                Senha
              </label>

              <div className="relative">
                <LockKeyhole
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9AA69E]"
                />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="h-13 w-full rounded-xl border border-[#E5EBE6] bg-[#FAFBFA] pl-11 pr-12 text-sm outline-none transition placeholder:text-[#A8B1AB] focus:border-[#27845B] focus:bg-white focus:ring-4 focus:ring-[#27845B]/10"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Ocultar senha" : "Mostrar senha"
                  }
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9AA69E] hover:text-[#153D32]"
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#153D32] text-sm font-semibold text-white shadow-sm transition hover:bg-[#205442] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Entrando..." : "Entrar na plataforma"}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <div className="my-8 border-t border-[#E5EBE6]" />

          <p className="text-center text-sm text-[#718078]">
            Sua empresa ainda não está cadastrada?
          </p>

          <Link
            href="/cadastro"
            className="mt-3 flex h-12 w-full items-center justify-center rounded-xl border border-[#DCE6DE] text-sm font-semibold text-[#153D32] transition hover:border-[#27845B] hover:bg-[#F6F8F6]"
          >
            Cadastrar minha empresa
          </Link>

          <p className="mt-8 text-center text-xs text-[#9AA69E]">
            Ao entrar, você concorda com os termos de uso e a política de
            privacidade da EcoMatch.
          </p>
        </div>
      </section>
    </main>
  );
}
