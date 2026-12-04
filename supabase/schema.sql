-- Triada · App de propiedades 3M Consultora
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.

create extension if not exists pgcrypto;

-- Equipo: quién puede entrar al panel
create table if not exists public.equipo (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre  text not null,
  rol     text not null default 'editor' check (rol in ('admin','editor')),
  creado  timestamptz not null default now()
);

-- Ficha única de propiedad
create table if not exists public.propiedades (
  id                 text primary key,
  titulo             text not null,
  tipo               text check (tipo in ('Casa','Departamento','Terreno','Campo','Comercial')),
  zona               text,
  lat                double precision,
  lng                double precision,
  maps_url           text,
  superficie         numeric,
  superficie_unidad  text check (superficie_unidad in ('m²','ha')),
  moneda             text not null default 'USD' check (moneda in ('USD','Gs')),
  precio_total       numeric,
  precio_por_unidad  numeric,
  unidad_precio      text check (unidad_precio in ('m²','ha')),
  consultar          boolean not null default false,
  estado             text not null default 'disponible' check (estado in ('disponible','reservada','vendida','oculta')),
  fotos              text[] not null default '{}',   -- URLs; la primera es la portada (foto real)
  descripcion        text,
  captador           text,                           -- interno
  dueno              text,                           -- interno
  notas_internas     text,                           -- interno
  a_revisar          text,                           -- interno
  orden              int,
  creado             timestamptz not null default now(),
  editado            timestamptz not null default now(),
  editado_por        uuid references auth.users(id)
);

create or replace function public.tocar_editado() returns trigger language plpgsql as $$
begin new.editado := now(); new.editado_por := auth.uid(); return new; end $$;
drop trigger if exists propiedades_editado on public.propiedades;
create trigger propiedades_editado before update on public.propiedades
  for each row execute function public.tocar_editado();

create or replace function public.es_equipo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipo where user_id = auth.uid())
$$;

-- Vista pública: solo lo que ve el catálogo (sin captador, dueño ni notas)
create or replace view public.catalogo_publico with (security_invoker = false) as
  select id, titulo, tipo, zona, lat, lng, maps_url, superficie, superficie_unidad,
         moneda, precio_total, precio_por_unidad, unidad_precio, consultar,
         estado, fotos, descripcion, orden, creado
  from public.propiedades
  where estado <> 'oculta';
grant select on public.catalogo_publico to anon, authenticated;

-- Permisos
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.propiedades to authenticated;
grant select on public.equipo to authenticated;
grant execute on function public.es_equipo() to anon, authenticated;
alter table public.propiedades enable row level security;
alter table public.equipo      enable row level security;

drop policy if exists "equipo lee y edita propiedades" on public.propiedades;
create policy "equipo lee y edita propiedades" on public.propiedades
  for all to authenticated using (public.es_equipo()) with check (public.es_equipo());

drop policy if exists "equipo se ve" on public.equipo;
create policy "equipo se ve" on public.equipo
  for select to authenticated using (public.es_equipo());

-- Fotos (bucket público para que el catálogo las muestre)
insert into storage.buckets (id, name, public) values ('fotos','fotos', true)
  on conflict (id) do nothing;
drop policy if exists "equipo sube fotos" on storage.objects;
create policy "equipo sube fotos" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.es_equipo());
drop policy if exists "equipo borra fotos" on storage.objects;
create policy "equipo borra fotos" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.es_equipo());
