
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  User,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AddressData = {
  street: string;
  neighborhood: string;
  city: string;
  state: string;
};

export default function CadastroPage() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [cepMessage, setCepMessage] = useState("");

  const [form, setForm] = useState({
    trade_name: "",
    legal_name: "",
    cnpj: "",
    industry_type: "",
    email: "",
    phone: "",
    password: "",
    zip_code: "",
    street: "",
    street_number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
    website: "",
  });

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function formatCNPJ(value: string) {
    return value
      .replace(/\D/g, "")
      .slice(0, 14)
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }

  function formatCEP(value: string) {
    const numbers = value.replace(/\D/g, "").slice(0, 8);

    return numbers.length > 5
      ? `${numbers.slice(0, 5)}-${numbers.slice(5)}`
      : numbers;
  }

  function formatPhone(value: string) {
    const numbers = value.replace(/\D/g, "").slice(0, 11);

    if (numbers.length <= 10) {
      return numbers
        .replace(/^(\d{2})(\d)/, "($1) $2")
        .replace(/(\d{4})(\d)/, "$1-$2");
    }

    return numbers
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{5})(\d)/, "$1-$2");
  }

  async function fetchAddressByCEP(cep: string): Promise<AddressData> {
    const response = await fetch(
      `https://viacep.com.br/ws/${cep}/json/`
    );

    if (!response.ok) {
      throw new Error("Não foi possível consultar o CEP.");
    }

    const address = await response.json();

    if (address.erro) {
      throw new Error("CEP não encontrado. Confira os números.");
    }

    return {
      street: address.logradouro || "",
      neighborhood: address.bairro || "",
      city: address.localidade || "",
      state: address.uf || "",
    };
  }

  async function lookupCEP() {
    const cep = form.zip_code.replace(/\D/g, "");

    if (!cep) {
      setCepMessage("");
      return;
    }

    if (cep.length !== 8) {
      setCepMessage("Digite um CEP com 8 números.");
      return;
    }

    setCepLoading(true);
    setCepMessage("");

    try {
      const address = await fetchAddressByCEP(cep);

      setForm((current) => ({
        ...current,
        street: address.street || current.street,
        neighborhood: address.neighborhood || current.neighborhood,
        city: address.city,
        state: address.state,
      }));

      setCepMessage("Endereço localizado. Confira os dados e informe o número.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível consultar o CEP.";

      setCepMessage(message);
    } finally {
      setCepLoading(false);
    }
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setError("");
    setSuccess("");

    const cnpjNumbers = form.cnpj.replace(/\D/g, "");
    const cepNumbers = form.zip_code.replace(/\D/g, "");
    const phoneNumbers = form.phone.replace(/\D/g, "");

    if (phoneNumbers.length !== 10 && phoneNumbers.length !== 11) {
      setError("Informe um WhatsApp válido com DDD e 10 ou 11 dígitos.");
      return;
    }

    if (cnpjNumbers.length !== 14) {
      setError("Informe um CNPJ com 14 dígitos.");
      return;
    }

    if (form.password.length < 8) {
      setError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    if (!form.industry_type) {
      setError("Selecione o setor de atuação da empresa.");
      return;
    }

    if (cepNumbers.length > 0 && cepNumbers.length !== 8) {
      setError("Informe um CEP válido com 8 números.");
      return;
    }

    setLoading(true);

    try {
      let addressData: AddressData = {
        street: form.street,
        neighborhood: form.neighborhood,
        city: form.city,
        state: form.state,
      };

      // Se houver CEP, a plataforma consulta novamente
      // antes de salvar o cadastro.
      if (cepNumbers.length === 8) {
        try {
          addressData = await fetchAddressByCEP(cepNumbers);
        } catch (err) {
          throw new Error(
            err instanceof Error
              ? err.message
              : "Não foi possível validar o CEP."
          );
        }
      }

      const { data, error: signUpError } =
        await supabase.auth.signUp({
          email: form.email.trim().toLowerCase(),
          password: form.password,
          options: {
            data: {
              trade_name: form.trade_name.trim(),
              legal_name: form.legal_name.trim(),
              company_name: form.trade_name.trim(),
              cnpj: cnpjNumbers,
              industry_type: form.industry_type,
              email: form.email.trim().toLowerCase(),
              phone: form.phone.replace(/\D/g, ""),
              zip_code: cepNumbers,
              street: addressData.street,
              street_number: form.street_number,
              complement: form.complement,
              neighborhood: addressData.neighborhood,
              city: addressData.city,
              state: addressData.state,
              website: form.website,
            },
          },
        });

      if (signUpError) {
        throw signUpError;
      }

      if (!data.user) {
        throw new Error("Não foi possível criar sua conta.");
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setSuccess(
        "Sua conta foi criada! Para acessar a plataforma, entre na EcoMatch com seu e-mail e senha."
      );
    } catch (err: unknown) {
      console.error("Erro no cadastro:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível concluir o cadastro.";

      if (
        message.toLowerCase().includes("already registered") ||
        message.toLowerCase().includes("already exists")
      ) {
        setError("Este e-mail já possui uma conta cadastrada.");
      } else if (
        message.toLowerCase().includes("duplicate key") ||
        message.toLowerCase().includes("companies_cnpj_unique")
      ) {
        setError("Já existe uma empresa cadastrada com este CNPJ.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#DDE6DF] bg-white px-4 py-3 text-sm text-[#18352A] outline-none transition placeholder:text-[#A0ADA4] focus:border-[#27845B] focus:ring-4 focus:ring-[#27845B]/10";

  const labelClass =
    "mb-2 block text-sm font-semibold text-[#294438]";

  const readOnlyClass =
    "w-full cursor-not-allowed rounded-xl border border-[#DDE6DF] bg-[#F1F5F1] px-4 py-3 text-sm text-[#61756A] outline-none";

  return (
    <main className="h-screen overflow-hidden bg-[#F5F8F5]">
      <div className="grid h-full lg:grid-cols-[0.88fr_1.12fr]">
        {/* PAINEL ESQUERDO */}
        <aside className="relative hidden h-screen overflow-hidden bg-[#123D30] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
          <div className="pointer-events-none absolute -right-40 -top-32 h-[480px] w-[480px] rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-20 -top-12 h-[320px] w-[320px] rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -bottom-48 -left-40 h-[500px] w-[500px] rounded-full bg-[#27845B]/20 blur-3xl" />

          <Link
            href="/"
            className="relative z-10 flex w-fit items-center gap-3"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
              <Leaf size={25} />
            </div>
            <span className="text-2xl font-bold tracking-tight">
              EcoMatch
            </span>
          </Link>

          <div className="relative z-10 mx-auto w-full max-w-lg">


            <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight xl:text-5xl">
              O próximo ciclo da sua empresa começa aqui.
            </h1>

            <p className="mt-6 max-w-md text-base leading-7 text-emerald-100/75">
              Conecte sua empresa a novas oportunidades,
              transforme resíduos em recursos e encontre
              parceiros para uma indústria mais inteligente.
            </p>

            <div className="mt-10 space-y-5">
              {[
                "Encontre compradores e fornecedores",
                "Publique materiais e oportunidades",
                "Acompanhe suas conexões em um só lugar",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3">
                  <CheckCircle2
                    size={19}
                    className="shrink-0 text-emerald-300"
                  />
                  <span className="text-sm text-white/85">
                    {item}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-12 border-t border-white/10 pt-6">
              <p className="text-sm font-medium text-white/90">
                Um mercado. Novas possibilidades.
              </p>
              <p className="mt-1 text-xs text-white/50">
                Conectando empresas para transformar recursos.
              </p>
            </div>
          </div>

          <p className="relative z-10 text-xs text-white/45">
            © 2026 EcoMatch. Todos os direitos reservados.
          </p>
        </aside>

        {/* FORMULÁRIO */}
        <section className="h-screen overflow-y-auto overscroll-contain px-5 py-8 sm:px-10 lg:px-12 xl:px-16">
          <div className="mx-auto w-full max-w-2xl">
            <Link
              href="/"
              className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#61756A] transition hover:text-[#153D32]"
            >
              <ArrowLeft size={16} />
              Voltar ao início
            </Link>

            <div className="mb-8">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E5F1E9] text-[#27845B] lg:hidden">
                <Leaf size={25} />
              </div>

              <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#27845B]">
                Cadastro empresarial
              </p>

              <h2 className="text-3xl font-bold tracking-tight text-[#17392D]">
                Faça parte da EcoMatch
              </h2>

              <p className="mt-2 text-sm leading-6 text-[#718078]">
                Cadastre sua empresa e crie seu primeiro acesso à plataforma.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-7">
              {/* DADOS DA EMPRESA */}
              <div>
                <div className="mb-4 flex items-center gap-2">
                  <Building2 size={18} className="text-[#27845B]" />
                  <h3 className="font-semibold text-[#1B3B2F]">
                    Dados da empresa
                  </h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Nome fantasia *
                    </label>
                    <input
                      required
                      className={inputClass}
                      placeholder="Como sua empresa é conhecida"
                      value={form.trade_name}
                      onChange={(e) =>
                        updateField("trade_name", e.target.value)
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Razão social *
                    </label>
                    <input
                      required
                      className={inputClass}
                      placeholder="Nome empresarial registrado"
                      value={form.legal_name}
                      onChange={(e) =>
                        updateField("legal_name", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>CNPJ *</label>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={18}
                      className={inputClass}
                      placeholder="00.000.000/0000-00"
                      value={form.cnpj}
                      onChange={(e) =>
                        updateField("cnpj", formatCNPJ(e.target.value))
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Setor de atuação *
                    </label>
                    <select
                      required
                      className={inputClass}
                      value={form.industry_type}
                      onChange={(e) =>
                        updateField("industry_type", e.target.value)
                      }
                    >
                      <option value="">Selecione</option>
                      <option value="Industria">Indústria</option>
                      <option value="Reciclagem">Reciclagem</option>
                      <option value="Construcao">Construção civil</option>
                      <option value="Comercio">Comércio</option>
                      <option value="Agronegocio">Agronegócio</option>
                      <option value="Logistica">Logística</option>
                      <option value="Tecnologia">Tecnologia</option>
                      <option value="Servicos">Serviços</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* LOCALIZAÇÃO */}
              <div className="border-t border-[#E3EAE4] pt-6">
                <div className="mb-4 flex items-center gap-2">
                  <MapPin size={18} className="text-[#27845B]" />
                  <h3 className="font-semibold text-[#1B3B2F]">
                    Localização
                  </h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>CEP</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={9}
                      className={inputClass}
                      placeholder="00000-000"
                      value={form.zip_code}
                      onChange={(e) => {
                        const newCEP = formatCEP(e.target.value);

                        setForm((current) => ({
                          ...current,
                          zip_code: newCEP,
                          street: "",
                          neighborhood: "",
                          city: "",
                          state: "",
                        }));

                        setCepMessage("");
                      }}
                      onBlur={lookupCEP}
                    />

                    <p
                      className="mt-2 text-xs text-[#829087]"
                      aria-live="polite"
                    >
                      {cepLoading
                        ? "Buscando endereço..."
                        : cepMessage ||
                        "Digite o CEP para localizar automaticamente o endereço."}
                    </p>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Estado
                    </label>
                    <input
                      className={readOnlyClass}
                      value={form.state}
                      placeholder="Preenchido pelo CEP"
                      readOnly
                      tabIndex={-1}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Rua / Avenida
                    </label>
                    <input
                      className={inputClass}
                      placeholder="Preenchido pelo CEP"
                      value={form.street}
                      onChange={(e) =>
                        updateField("street", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Número
                    </label>
                    <input
                      className={inputClass}
                      placeholder="Número"
                      value={form.street_number}
                      onChange={(e) =>
                        updateField("street_number", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Complemento
                    </label>
                    <input
                      className={inputClass}
                      placeholder="Sala, bloco, galpão..."
                      value={form.complement}
                      onChange={(e) =>
                        updateField("complement", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Bairro
                    </label>
                    <input
                      className={inputClass}
                      placeholder="Preenchido pelo CEP"
                      value={form.neighborhood}
                      onChange={(e) =>
                        updateField("neighborhood", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Cidade
                    </label>
                    <input
                      className={readOnlyClass}
                      value={form.city}
                      placeholder="Preenchida pelo CEP"
                      readOnly
                      tabIndex={-1}
                    />
                  </div>
                </div>
              </div>

              {/* PRIMEIRO ACESSO */}
              <div className="border-t border-[#E3EAE4] pt-6">
                <div className="mb-4 flex items-center gap-2">
                  <User size={18} className="text-[#27845B]" />
                  <h3 className="font-semibold text-[#1B3B2F]">
                    Primeiro acesso
                  </h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>
                      E-mail corporativo *
                    </label>

                    <div className="relative">
                      <Mail
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#91A097]"
                      />
                      <input
                        required
                        type="email"
                        className={`${inputClass} pl-10`}
                        placeholder="voce@empresa.com.br"
                        value={form.email}
                        onChange={(e) =>
                          updateField("email", e.target.value)
                        }
                      />
                    </div>
                  </div>


                  <div>
                    <label className={labelClass}>
                      WhatsApp para contato *
                    </label>

                    <div className="relative">
                      <Phone
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#91A097]"
                      />
                      <input
                        required
                        type="tel"
                        inputMode="numeric"
                        maxLength={15}
                        className={`${inputClass} pl-10`}
                        placeholder="(11) 99999-9999"
                        value={form.phone}
                        onChange={(e) =>
                          updateField("phone", formatPhone(e.target.value))
                        }
                      />
                    </div>

                    <p className="mt-2 text-xs leading-5 text-[#829087]">
                      Informe um número com WhatsApp ativo. Após a aceitação de um
                      interesse, outras empresas poderão entrar em contato por esse
                      número para combinar os detalhes da negociação.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Site da empresa
                    </label>
                    <input
                      type="url"
                      className={inputClass}
                      placeholder="https://www.suaempresa.com.br"
                      value={form.website}
                      onChange={(e) =>
                        updateField("website", e.target.value)
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Crie uma senha *
                    </label>

                    <div className="relative">
                      <LockKeyhole
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#91A097]"
                      />

                      <input
                        required
                        minLength={8}
                        type={showPassword ? "text" : "password"}
                        className={`${inputClass} pl-10 pr-12`}
                        placeholder="Mínimo de 8 caracteres"
                        value={form.password}
                        onChange={(e) =>
                          updateField("password", e.target.value)
                        }
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword(!showPassword)
                        }
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#91A097] hover:text-[#153D32]"
                        aria-label={
                          showPassword
                            ? "Ocultar senha"
                            : "Mostrar senha"
                        }
                      >
                        {showPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </div>

                    <p className="mt-2 text-xs text-[#829087]">
                      Este será o primeiro acesso administrativo da empresa.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !!success}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#174B38] px-5 py-4 text-sm font-bold text-white shadow-lg shadow-[#174B38]/15 transition hover:bg-[#216448] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Criando cadastro...
                  </>
                ) : (
                  <>
                    Criar conta empresarial
                    <ArrowRight size={18} />
                  </>
                )}
              </button>

              <p className="text-center text-sm text-[#718078]">
                Já possui uma conta?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-[#27845B] hover:underline"
                >
                  Entrar na EcoMatch
                </Link>
              </p>

              <p className="pb-8 text-center text-xs leading-5 text-[#9AA69E]">
                Ao continuar, você declara que possui autorização para
                cadastrar a empresa e concorda com os termos de uso
                e a política de privacidade da EcoMatch.
              </p>
            </form>
          </div>
        </section>
      </div >

      {/* MODAL PERSONALIZADO DE SUCESSO */}
      {
        success && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#102B20]/65 px-4 py-8 backdrop-blur-sm"
            role="presentation"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="cadastro-sucesso-titulo"
              className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl sm:p-9"
            >
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#E5F1E9] text-[#27845B]">
                <CheckCircle2 size={34} />
              </div>

              <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#27845B]">
                EcoMatch
              </p>

              <h2
                id="cadastro-sucesso-titulo"
                className="text-2xl font-bold text-[#17392D]"
              >
                Cadastro iniciado!
              </h2>

              <p className="mt-4 text-sm leading-7 text-[#61756A]">
                {success}
              </p>

              <button
                type="button"
                onClick={() => {
                  setSuccess("");
                  router.push("/login");
                }}
                className="mt-7 w-full rounded-xl bg-[#174B38] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#216448]"
              >
                Ir para o login
              </button>
            </div>
          </div>
        )
      }
    </main >
  );
}
