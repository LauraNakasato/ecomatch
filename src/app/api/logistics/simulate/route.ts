import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LogisticsError, simulate } from "@/lib/logistics/simulate";
import type { LocationInput } from "@/lib/logistics/types";

export const maxDuration = 60; // geocodificação (1 req/s) + OSRM podem levar alguns segundos

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanLocation(v: unknown): LocationInput | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const s = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 120) : null);
  const city = s(o.city);
  if (!city) return null;
  return { city, state: s(o.state), address: s(o.address) };
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: { code: "unauthorized", message: "Sessão expirada. Entre novamente." } }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!body || typeof body.interestId !== "string" || !UUID.test(body.interestId) || typeof body.factorId !== "string" || !UUID.test(body.factorId)) {
      return NextResponse.json({ error: { code: "bad_request", message: "interestId e factorId (UUID) são obrigatórios." } }, { status: 400 });
    }
    const q = body.quantityKg == null || body.quantityKg === "" ? null : Number(body.quantityKg);
    if (q != null && (!Number.isFinite(q) || q <= 0 || q > 1e9)) {
      return NextResponse.json({ error: { code: "invalid_quantity", message: "Quantidade inválida." } }, { status: 422 });
    }

    const result = await simulate({
      supabase,
      userId: user.id,
      interestId: body.interestId,
      factorId: body.factorId,
      quantityKg: q,
      originOverride: cleanLocation(body.origin),
      destinationOverride: cleanLocation(body.destination),
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof LogisticsError) {
      return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
    }
    console.error("[logistics/simulate]", err);
    return NextResponse.json({ error: { code: "internal", message: "Erro inesperado ao calcular a estimativa." } }, { status: 500 });
  }
}
