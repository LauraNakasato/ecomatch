-- =====================================================================
-- EcoMatch — Módulo de Logística e Sustentabilidade (migração ADITIVA)
-- Não altera nem remove tabelas existentes. Seguro para reexecutar.
-- Rodar no SQL Editor do Supabase ou via `supabase db push`.
-- =====================================================================

-- 0) Pré-checagem dos tipos reais (aborta com mensagem clara se divergirem) -----------------
do $$
declare r record;
begin
  for r in
    select tbl, col from (values
      ('material_interests','id'), ('material_interests','material_id'),
      ('material_interests','buyer_company_id'), ('material_interests','seller_company_id'),
      ('materials','id'), ('materials','company_id'), ('companies','id')
    ) as v(tbl, col)
  loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = r.tbl and column_name = r.col and data_type = 'uuid'
    ) then
      raise exception 'EcoMatch logística: public.%.% não existe ou não é uuid. Ajuste os tipos desta migração.', r.tbl, r.col;
    end if;
  end loop;
end $$;

-- 1) Propriedade da empresa ----------------------------------------------------------------
-- Descobre a coluna de dono em public.companies. Se o seu projeto usa tabela de membros,
-- edite SOMENTE esta função: todas as políticas abaixo dependem dela.
do $$
declare owner_col text;
begin
  select column_name into owner_col
  from information_schema.columns
  where table_schema = 'public' and table_name = 'companies'
    and column_name in ('user_id','owner_id','auth_user_id','profile_id','created_by')
  order by array_position(array['user_id','owner_id','auth_user_id','profile_id','created_by'], column_name::text)
  limit 1;

  if owner_col is null then
    raise notice 'EcoMatch logística: nenhuma coluna de dono encontrada em companies; assumindo companies.id = auth.uid(). Revise logistics_owns_company().';
    execute $f$
      create or replace function public.logistics_owns_company(p_company_id uuid)
      returns boolean language sql stable security definer set search_path = public as $b$
        select exists (select 1 from public.companies c
                       where c.id = p_company_id and c.id::text = auth.uid()::text);
      $b$ $f$;
  else
    execute format($f$
      create or replace function public.logistics_owns_company(p_company_id uuid)
      returns boolean language sql stable security definer set search_path = public as $b$
        select exists (select 1 from public.companies c
                       where c.id = p_company_id and c.%I::text = auth.uid()::text);
      $b$ $f$, owner_col);
  end if;
end $$;

create or replace function public.logistics_is_participant(p_interest_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.material_interests mi
    where mi.id = p_interest_id
      and (public.logistics_owns_company(mi.buyer_company_id) or public.logistics_owns_company(mi.seller_company_id))
  );
$$;

-- A empresa pode ver a localização de uma contraparte somente se já houver interesse entre elas.
create or replace function public.logistics_can_view_company(p_company_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.logistics_owns_company(p_company_id) or exists (
    select 1 from public.material_interests mi
    where (mi.buyer_company_id = p_company_id and public.logistics_owns_company(mi.seller_company_id))
       or (mi.seller_company_id = p_company_id and public.logistics_owns_company(mi.buyer_company_id))
  );
$$;

revoke all on function public.logistics_owns_company(uuid) from public, anon;
revoke all on function public.logistics_is_participant(uuid) from public, anon;
revoke all on function public.logistics_can_view_company(uuid) from public, anon;
grant execute on function public.logistics_owns_company(uuid) to authenticated;
grant execute on function public.logistics_is_participant(uuid) to authenticated;
grant execute on function public.logistics_can_view_company(uuid) to authenticated;

-- 2) Fatores de emissão (configuráveis, com fonte e metodologia obrigatórias) ----------------
-- NENHUM fator é inserido por esta migração. Fatores globais ("is_global") devem ser cadastrados
-- por um administrador (SQL Editor / service_role) com valor, fonte e metodologia reais.
create table if not exists public.logistics_emission_factors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  vehicle_type text not null check (length(btrim(vehicle_type)) > 0),
  operation text not null default 'road_freight',
  factor_kg_co2e_per_tkm numeric(14,6) not null check (factor_kg_co2e_per_tkm >= 0),
  source_name text not null check (length(btrim(source_name)) > 0),
  source_url text,
  methodology text not null check (length(btrim(methodology)) > 0),
  reference_year integer check (reference_year between 1990 and 2100),
  scope_boundary text,                    -- ex.: fronteira do fator (tank-to-wheel / well-to-wheel), conforme a fonte
  is_global boolean not null default false,
  is_active boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists logistics_factors_active_idx
  on public.logistics_emission_factors (is_active, operation);
create index if not exists logistics_factors_owner_idx
  on public.logistics_emission_factors (created_by);

-- 3) Localização logística da empresa ----------------------------------------------------------
create table if not exists public.company_logistics_locations (
  company_id uuid primary key references public.companies(id) on delete cascade,
  city text not null check (length(btrim(city)) > 0),
  state text,
  address text,
  postal_code text,
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);

-- 4) Cache de geocodificação (somente service_role; sem políticas para usuários) -----------------
create table if not exists public.logistics_geocode_cache (
  query_key text primary key,
  query_text text not null,
  latitude numeric(9,6) not null,
  longitude numeric(9,6) not null,
  display_name text,
  provider text not null,
  precision text not null check (precision in ('address','city_centroid')),
  created_at timestamptz not null default now()
);

-- 5) Estimativas de transporte (gravadas apenas pelo servidor) -----------------------------------
create table if not exists public.logistics_estimates (
  id uuid primary key default gen_random_uuid(),
  interest_id uuid not null references public.material_interests(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  buyer_company_id uuid not null references public.companies(id) on delete cascade,
  seller_company_id uuid not null references public.companies(id) on delete cascade,
  material_name text,
  material_category text,
  mass_kg numeric(16,3) not null check (mass_kg > 0),
  distance_km numeric(12,3) not null check (distance_km >= 0),
  distance_method text not null check (distance_method in ('road_osrm','straight_line')),
  routing_provider text,
  origin_label text not null,
  destination_label text not null,
  origin_lat numeric(9,6) not null,
  origin_lon numeric(9,6) not null,
  destination_lat numeric(9,6) not null,
  destination_lon numeric(9,6) not null,
  origin_precision text not null check (origin_precision in ('address','city_centroid','manual_coordinates')),
  destination_precision text not null check (destination_precision in ('address','city_centroid','manual_coordinates')),
  emission_factor_id uuid references public.logistics_emission_factors(id) on delete set null,
  vehicle_type text not null,
  factor_kg_co2e_per_tkm numeric(14,6) not null,   -- snapshot: preserva o histórico se o fator mudar
  factor_source_name text not null,
  factor_methodology text not null,
  factor_reference_year integer,
  emissions_kg_co2e numeric(18,3) not null check (emissions_kg_co2e >= 0),
  assumptions jsonb not null default '[]'::jsonb,
  suggestions jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists logistics_estimates_interest_idx on public.logistics_estimates (interest_id, created_at desc);
create index if not exists logistics_estimates_buyer_idx on public.logistics_estimates (buyer_company_id, created_at desc);
create index if not exists logistics_estimates_seller_idx on public.logistics_estimates (seller_company_id, created_at desc);
create index if not exists logistics_estimates_material_idx on public.logistics_estimates (material_id);

-- 6) Cenários simulados --------------------------------------------------------------------------
create table if not exists public.logistics_scenarios (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.logistics_estimates(id) on delete cascade,
  interest_id uuid not null references public.material_interests(id) on delete cascade,
  buyer_company_id uuid not null references public.companies(id) on delete cascade,
  seller_company_id uuid not null references public.companies(id) on delete cascade,
  scenario_type text not null check (scenario_type in ('baseline','closer_supplier','consolidation','lower_emission_vehicle','route_optimization')),
  title text not null,
  scope text not null default 'single' check (scope in ('single','combined')),
  valid boolean not null default false,             -- true = redução/valor sustentado pelos dados
  invalid_reason text,
  distance_km numeric(12,3),
  mass_kg numeric(16,3) not null,
  factor_kg_co2e_per_tkm numeric(14,6),
  emissions_kg_co2e numeric(18,3),
  baseline_emissions_kg_co2e numeric(18,3),
  delta_kg_co2e numeric(18,3),
  reduction_pct numeric(8,3),
  distance_method text check (distance_method in ('road_osrm','straight_line')),
  assumptions jsonb not null default '[]'::jsonb,
  details jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists logistics_scenarios_estimate_idx on public.logistics_scenarios (estimate_id);
create index if not exists logistics_scenarios_interest_idx on public.logistics_scenarios (interest_id);

-- 7) Reduções verificadas (com comprovação). Só o administrador preenche verified_at. ------------
create table if not exists public.logistics_verified_reductions (
  id uuid primary key default gen_random_uuid(),
  interest_id uuid not null references public.material_interests(id) on delete cascade,
  scenario_id uuid references public.logistics_scenarios(id) on delete set null,
  claimed_kg_co2e numeric(18,3) not null check (claimed_kg_co2e >= 0),
  evidence_note text not null check (length(btrim(evidence_note)) > 0),
  evidence_url text,
  submitted_by uuid default auth.uid() references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  verified_kg_co2e numeric(18,3) check (verified_kg_co2e >= 0),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz
);
create index if not exists logistics_verified_interest_idx on public.logistics_verified_reductions (interest_id);

-- 8) RLS ---------------------------------------------------------------------------------------------
alter table public.logistics_emission_factors enable row level security;
alter table public.company_logistics_locations enable row level security;
alter table public.logistics_geocode_cache enable row level security;
alter table public.logistics_estimates enable row level security;
alter table public.logistics_scenarios enable row level security;
alter table public.logistics_verified_reductions enable row level security;

drop policy if exists "factors_select" on public.logistics_emission_factors;
create policy "factors_select" on public.logistics_emission_factors for select to authenticated
  using (is_active and (is_global or created_by = auth.uid()));
drop policy if exists "factors_insert_own" on public.logistics_emission_factors;
create policy "factors_insert_own" on public.logistics_emission_factors for insert to authenticated
  with check (is_global = false and created_by = auth.uid());
drop policy if exists "factors_update_own" on public.logistics_emission_factors;
create policy "factors_update_own" on public.logistics_emission_factors for update to authenticated
  using (is_global = false and created_by = auth.uid())
  with check (is_global = false and created_by = auth.uid());
drop policy if exists "factors_delete_own" on public.logistics_emission_factors;
create policy "factors_delete_own" on public.logistics_emission_factors for delete to authenticated
  using (is_global = false and created_by = auth.uid());

drop policy if exists "locations_select" on public.company_logistics_locations;
create policy "locations_select" on public.company_logistics_locations for select to authenticated
  using (public.logistics_can_view_company(company_id));
drop policy if exists "locations_insert" on public.company_logistics_locations;
create policy "locations_insert" on public.company_logistics_locations for insert to authenticated
  with check (public.logistics_owns_company(company_id));
drop policy if exists "locations_update" on public.company_logistics_locations;
create policy "locations_update" on public.company_logistics_locations for update to authenticated
  using (public.logistics_owns_company(company_id))
  with check (public.logistics_owns_company(company_id));
drop policy if exists "locations_delete" on public.company_logistics_locations;
create policy "locations_delete" on public.company_logistics_locations for delete to authenticated
  using (public.logistics_owns_company(company_id));

-- geocode_cache: nenhuma política => inacessível a usuários; service_role ignora RLS.

drop policy if exists "estimates_select" on public.logistics_estimates;
create policy "estimates_select" on public.logistics_estimates for select to authenticated
  using (public.logistics_is_participant(interest_id));
-- sem políticas de INSERT/UPDATE/DELETE: apenas o servidor (service_role) grava, evitando números forjados.

drop policy if exists "scenarios_select" on public.logistics_scenarios;
create policy "scenarios_select" on public.logistics_scenarios for select to authenticated
  using (public.logistics_is_participant(interest_id));

drop policy if exists "verified_select" on public.logistics_verified_reductions;
create policy "verified_select" on public.logistics_verified_reductions for select to authenticated
  using (public.logistics_is_participant(interest_id));
drop policy if exists "verified_insert" on public.logistics_verified_reductions;
create policy "verified_insert" on public.logistics_verified_reductions for insert to authenticated
  with check (
    public.logistics_is_participant(interest_id)
    and submitted_by = auth.uid()
    and verified_at is null and verified_by is null and verified_kg_co2e is null
  );

grant select, insert, update, delete on public.logistics_emission_factors to authenticated;
grant select, insert, update, delete on public.company_logistics_locations to authenticated;
grant select on public.logistics_estimates, public.logistics_scenarios to authenticated;
grant select, insert on public.logistics_verified_reductions to authenticated;

-- 9) Histórico e indicadores (security invoker: RLS continua valendo) -------------------------------
-- Considera a ESTIMATIVA MAIS RECENTE de cada negociação. Mantém separados:
--   (a) emissões estimadas de transporte, (b) reduções potenciais simuladas (melhor cenário
--   isolado por negociação; cenários não são cumulativos), (c) reduções verificadas (com comprovação).
-- Emissões evitadas por reciclagem/substituição de matéria-prima NÃO entram aqui.
create or replace function public.logistics_environment_summary(
  p_company_id uuid,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_only_accepted boolean default true
) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare result jsonb;
begin
  if not public.logistics_owns_company(p_company_id) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  with latest as (
    select distinct on (e.interest_id) e.*
    from public.logistics_estimates e
    join public.material_interests mi on mi.id = e.interest_id
    where (e.buyer_company_id = p_company_id or e.seller_company_id = p_company_id)
      and (not p_only_accepted or mi.status = 'accepted')
      and (p_from is null or e.created_at >= p_from)
      and (p_to is null or e.created_at < p_to)
    order by e.interest_id, e.created_at desc
  ),
  best as (
    select l.id as estimate_id,
           max(s.delta_kg_co2e) filter (where s.valid and s.scope = 'single' and s.scenario_type <> 'baseline' and s.delta_kg_co2e > 0) as best_single,
           count(*) filter (where s.valid and s.scope = 'combined' and s.delta_kg_co2e > 0) as combined_ops
    from latest l left join public.logistics_scenarios s on s.estimate_id = l.id
    group by l.id
  )
  select jsonb_build_object(
    'estimates_count', (select count(*) from latest),
    'total_emissions_kg_co2e', (select coalesce(sum(emissions_kg_co2e), 0) from latest),
    'total_distance_km', (select coalesce(sum(distance_km), 0) from latest),
    'total_mass_kg', (select coalesce(sum(mass_kg), 0) from latest),
    'straight_line_count', (select count(*) from latest where distance_method = 'straight_line'),
    'potential_reduction_kg_co2e', (select coalesce(sum(best_single), 0) from best),
    'consolidation_opportunities', (select coalesce(sum(combined_ops), 0) from best),
    'verified_reduction_kg_co2e', (
      select coalesce(sum(v.verified_kg_co2e), 0)
      from public.logistics_verified_reductions v
      where v.verified_at is not null and v.interest_id in (select interest_id from latest)
    ),
    'by_material', coalesce((
      select jsonb_agg(m order by m.emissions_kg_co2e desc)
      from (
        select material_name, material_category, count(*) as estimates,
               sum(mass_kg) as mass_kg, sum(distance_km) as distance_km, sum(emissions_kg_co2e) as emissions_kg_co2e
        from latest group by material_name, material_category
      ) m
    ), '[]'::jsonb),
    'by_month', coalesce((
      select jsonb_agg(x order by x.month)
      from (
        select to_char(date_trunc('month', created_at), 'YYYY-MM') as month,
               sum(emissions_kg_co2e) as emissions_kg_co2e, sum(distance_km) as distance_km
        from latest group by 1
      ) x
    ), '[]'::jsonb)
  ) into result;

  return result;
end $$;

revoke all on function public.logistics_environment_summary(uuid, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.logistics_environment_summary(uuid, timestamptz, timestamptz, boolean) to authenticated;

-- 10) Modelo para cadastrar um fator GLOBAL (executar como admin; preencher com dados reais da fonte):
-- insert into public.logistics_emission_factors
--   (name, vehicle_type, operation, factor_kg_co2e_per_tkm, source_name, source_url, methodology,
--    reference_year, scope_boundary, is_global)
-- values ('<nome>', '<tipo de veículo>', 'road_freight', <VALOR DA FONTE>, '<fonte>', '<url>',
--         '<metodologia/fronteira>', <ano>, '<fronteira>', true);
