
import Link from "next/link";
import {
    ArrowUpRight,
    Recycle,
    Leaf,
    Package,
    Factory,
    Globe2,
    Building2,
    ShieldCheck,
    Sparkles,
    Zap,
} from "lucide-react";

export default function Home() {
    return (
        <main className="flex min-h-[100svh] flex-col overflow-hidden bg-[#F7F9F7] text-[#172B24]">
            {/* NAVBAR */}
            <header className="relative z-20 shrink-0 border-b border-[#E8EEE9] bg-white/90 backdrop-blur-xl">
                <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-6 lg:px-12">
                    <Link href="/" className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#153D32] text-[#8DE2B4] shadow-lg shadow-[#153D32]/15">
                            <Recycle size={24} />
                        </div>

                        <div>
                            <span className="block text-[21px] font-bold tracking-tight text-[#153D32]">
                                EcoMatch
                            </span>
                            <span className="block text-[9px] font-semibold uppercase tracking-[2.5px] text-[#83938A]">
                                Circular business network
                            </span>
                        </div>
                    </Link>

                    <div className="flex items-center gap-3">
                        <Link
                            href="/login"
                            className="hidden rounded-lg px-4 py-2.5 text-sm font-semibold text-[#153D32] transition hover:bg-[#F0F5F1] sm:block"
                        >
                            Entrar
                        </Link>

                        <Link
                            href="/cadastro"
                            className="flex items-center gap-2 rounded-xl bg-[#153D32] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#153D32]/15 transition hover:-translate-y-0.5 hover:bg-[#205744]"
                        >
                            Cadastrar empresa
                            <ArrowUpRight size={16} />
                        </Link>
                    </div>
                </div>
            </header>

            {/* HERO */}
            <section className="relative flex flex-1 items-center">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(39,132,91,0.10),transparent_40%)]" />

                <div className="relative mx-auto grid w-full max-w-[1440px] items-center gap-8 px-6 py-5 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10 lg:px-12 lg:py-4">

                    {/* TEXTO PRINCIPAL */}
                    <div className="relative z-10">
                        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#DCEBE0] bg-white px-4 py-2 shadow-sm">
                            <span className="h-2 w-2 rounded-full bg-[#36B879] shadow-[0_0_12px_#36B879]" />
                            <span className="text-xs font-semibold tracking-wide text-[#347653]">
                                O marketplace da economia circular
                            </span>
                            <Sparkles size={14} className="text-[#27845B]" />
                        </div>

                        <h1 className="max-w-[760px] text-[46px] font-bold leading-[1.08] tracking-[-2.5px] text-[#153D32] sm:text-6xl lg:text-[70px]">
                            O que sobra para uma empresa pode ser{" "}
                            <span className="relative text-[#27845B]">
                                oportunidade
                                <svg
                                    className="absolute -bottom-2 left-0 w-full"
                                    viewBox="0 0 320 12"
                                    fill="none"
                                >
                                    <path
                                        d="M3 8C85 1 221 -1 317 6"
                                        stroke="#8AD8A9"
                                        strokeWidth="5"
                                        strokeLinecap="round"
                                    />
                                </svg>
                            </span>{" "}
                            para outra.
                        </h1>

                        <p className="mt-5 max-w-[570px] text-base leading-8 text-[#718078] sm:text-lg">
                            Conectamos empresas que possuem materiais disponíveis a empresas
                            que precisam deles. Mais negócios, menos desperdício e uma cadeia
                            produtiva mais inteligente.
                        </p>

                        {/* BOTÃO DE CADASTRO */}
                        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                            <Link
                                href="/cadastro"
                                className="flex items-center justify-center gap-3 rounded-xl bg-[#153D32] px-7 py-4 text-sm font-semibold text-white shadow-xl shadow-[#153D32]/15 transition hover:-translate-y-1 hover:bg-[#205744]"
                            >
                                Cadastrar minha empresa
                                <ArrowUpRight size={18} />
                            </Link>
                        </div>

                        <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4 border-t border-[#E5ECE6] pt-5">
                            <div className="flex items-center gap-2 text-xs font-medium text-[#718078]">
                                <ShieldCheck size={17} className="text-[#27845B]" />
                                Ambiente empresarial
                            </div>

                            <div className="flex items-center gap-2 text-xs font-medium text-[#718078]">
                                <Globe2 size={17} className="text-[#27845B]" />
                                Conexões inteligentes
                            </div>

                            <div className="flex items-center gap-2 text-xs font-medium text-[#718078]">
                                <Leaf size={17} className="text-[#27845B]" />
                                Economia circular
                            </div>
                        </div>
                    </div>

                    {/* PAINEL VISUAL */}
                    <div className="relative mx-auto w-full max-w-[590px]">
                        <div className="absolute -right-12 -top-16 h-72 w-72 rounded-full bg-[#A8E6BF]/30 blur-[90px]" />
                        <div className="absolute -bottom-10 -left-12 h-64 w-64 rounded-full bg-[#27845B]/10 blur-[80px]" />

                        <div className="relative overflow-hidden rounded-[30px] border border-[#DCE8DF] bg-white p-3 shadow-[0_30px_100px_rgba(21,61,50,0.13)]">
                            <div className="rounded-[22px] bg-[#102F27] p-5 text-white sm:p-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-[#A6C5B4]">
                                            ECOSYSTEM OVERVIEW
                                        </p>
                                        <p className="mt-1 text-lg font-semibold">
                                            Rede de oportunidades
                                        </p>
                                    </div>

                                    <div className="rounded-xl border border-white/10 bg-white/10 p-3">
                                        <Globe2 size={21} className="text-[#85D9A8]" />
                                    </div>
                                </div>

                                <div className="relative my-5 flex h-[190px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#174538]">
                                    <div className="absolute h-64 w-64 rounded-full border border-[#74D6A1]/20" />
                                    <div className="absolute h-48 w-48 rounded-full border border-[#74D6A1]/25" />
                                    <div className="absolute h-32 w-32 rounded-full border border-[#74D6A1]/30" />
                                    <div className="absolute h-20 w-20 rounded-full bg-[#55C68A]/20 blur-2xl" />

                                    <div className="absolute left-[18%] top-[24%] flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#24654D] shadow-lg">
                                        <Factory size={22} className="text-[#A5E7BF]" />
                                    </div>

                                    <div className="absolute right-[18%] top-[20%] flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#24654D] shadow-lg">
                                        <Building2 size={22} className="text-[#A5E7BF]" />
                                    </div>

                                    <div className="absolute bottom-[19%] left-[25%] flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#24654D] shadow-lg">
                                        <Package size={22} className="text-[#A5E7BF]" />
                                    </div>

                                    <div className="absolute bottom-[19%] right-[22%] flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#24654D] shadow-lg">
                                        <Recycle size={22} className="text-[#A5E7BF]" />
                                    </div>

                                    <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-[26px] border border-[#B5F2CE]/30 bg-[#27845B] shadow-[0_0_60px_rgba(90,220,145,0.3)]">
                                        <Recycle size={39} className="text-white" />
                                    </div>

                                    <div className="absolute bottom-3 left-0 right-0 text-center text-[10px] font-semibold uppercase tracking-[3px] text-[#A6CDB7]">
                                        Connected circular economy
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                                        <div className="flex items-center gap-2 text-[#A6CDB7]">
                                            <Zap size={15} />
                                            <span className="text-[10px] font-semibold uppercase tracking-wider">
                                                Inteligência
                                            </span>
                                        </div>
                                        <p className="mt-2 text-sm font-semibold">
                                            Conexões estratégicas
                                        </p>
                                    </div>

                                    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                                        <div className="flex items-center gap-2 text-[#A6CDB7]">
                                            <Leaf size={15} />
                                            <span className="text-[10px] font-semibold uppercase tracking-wider">
                                                Sustentabilidade
                                            </span>
                                        </div>
                                        <p className="mt-2 text-sm font-semibold">
                                            Recursos valorizados
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* FOOTER */}
            <footer className="shrink-0 border-t border-[#E5ECE6] bg-white">
                <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-5 px-6 py-5 md:flex-row md:items-center lg:px-12">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#153D32] text-[#8DE2B4]">
                            <Recycle size={22} />
                        </div>

                        <div>
                            <p className="font-bold text-[#153D32]">EcoMatch</p>
                            <p className="text-[10px] text-[#83938A]">
                                Circular business network
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-[#718078]">
                        <Link href="/materiais" className="transition hover:text-[#27845B]">
                            Materiais
                        </Link>

                        <Link href="/empresas" className="transition hover:text-[#27845B]">
                            Empresas
                        </Link>

                        <Link href="/login" className="transition hover:text-[#27845B]">
                            Entrar
                        </Link>

                        <Link href="/cadastro" className="transition hover:text-[#27845B]">
                            Cadastrar
                        </Link>
                    </div>

                    <p className="text-xs text-[#9AA69F]">
                        © 2026 EcoMatch. Todos os direitos reservados.
                    </p>
                </div>
            </footer>
        </main>
    );
}
