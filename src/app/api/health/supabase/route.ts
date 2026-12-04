
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();

    const { error } = await supabase
      .from("companies")
      .select("id")
      .limit(1);

    if (error) {
      console.error("Erro na conexão com Supabase:", error.message);

      return NextResponse.json(
        {
          connected: false,
          message: "Não foi possível consultar a tabela companies.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      connected: true,
      message: "Conexão com Supabase funcionando!",
    });
  } catch (error) {
    console.error("Falha ao conectar com Supabase:", error);

    return NextResponse.json(
      {
        connected: false,
        message: "Falha ao inicializar o cliente Supabase.",
      },
      { status: 500 }
    );
  }
}
