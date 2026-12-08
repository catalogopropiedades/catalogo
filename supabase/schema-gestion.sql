-- Triada · App interna 3M Consultora · Módulos de gestión
-- Correr DESPUÉS de schema.sql. Pegar completo en Supabase → SQL Editor → Run.
-- Se puede correr más de una vez: no borra datos.
--
-- Agrega: rol "lector" (solo mira), tareas, publicaciones, pautas y consultas.

-- 1. Roles: admin (todo), editor (carga y edita), lector (solo mira)
alter table public.equipo drop constraint if exists equipo_rol_check;
alter table public.equipo add constraint equipo_rol_check check (rol in ('admin','editor','lector'));
alter table public.equipo add column if not exists correo text;

create or replace function public.es_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipo where user_id = auth.uid() and rol in ('admin','editor'))
$$;
grant execute on function public.es_editor() to authenticated;

-- Propiedades: todo el equipo lee; solo admin y editor cambian
drop policy if exists "equipo lee y edita propiedades" on public.propiedades;
drop policy if exists "equipo lee propiedades" on public.propiedades;
drop policy if exists "editores cambian propiedades" on public.propiedades;
create policy "equipo lee propiedades" on public.propiedades
  for select to authenticated using (public.es_equipo());
create policy "editores cambian propiedades" on public.propiedades
  for all to authenticated using (public.es_editor()) with check (public.es_editor());

drop policy if exists "equipo sube fotos" on storage.objects;
create policy "equipo sube fotos" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.es_editor());
drop policy if exists "equipo borra fotos" on storage.objects;
create policy "equipo borra fotos" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.es_editor());

-- Marca de "editado" sin usuario (para las tablas nuevas)
create or replace function public.tocar_editado_simple() returns trigger language plpgsql as $$
begin new.editado := now(); return new; end $$;

-- 2. Tareas
create table if not exists public.tareas (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null,
  detalle       text,
  responsable   text,
  propiedad_id  text references public.propiedades(id) on delete set null,
  vence         date,
  prioridad     text not null default 'normal' check (prioridad in ('normal','alta')),
  estado        text not null default 'pendiente' check (estado in ('pendiente','en curso','hecha')),
  creado        timestamptz not null default now(),
  creado_por    uuid default auth.uid() references auth.users(id) on delete set null,
  editado       timestamptz not null default now()
);

-- 3. Publicaciones: dónde está publicada cada propiedad
create table if not exists public.publicaciones (
  id            uuid primary key default gen_random_uuid(),
  propiedad_id  text not null references public.propiedades(id) on delete cascade,
  canal         text not null check (canal in ('Marketplace','InfoCasas','Clasipar','Instagram','Facebook','Estado de WhatsApp','Otro')),
  link          text,
  publicada     date not null default current_date,
  renovar_cada  int default 7,          -- días; vacío = no hace falta renovar
  estado        text not null default 'activa' check (estado in ('activa','pausada','dada de baja')),
  notas         text,
  creado        timestamptz not null default now(),
  creado_por    uuid default auth.uid() references auth.users(id) on delete set null,
  editado       timestamptz not null default now()
);

-- 4. Pautas de Meta Ads
create table if not exists public.pautas (
  id                  uuid primary key default gen_random_uuid(),
  nombre              text not null,
  propiedad_id        text references public.propiedades(id) on delete set null,
  inicio              date not null default current_date,
  fin                 date,
  presupuesto_diario  numeric,          -- en guaraníes
  gasto               numeric,          -- en guaraníes, según Business Suite
  mensajes            int,
  estado              text not null default 'activa' check (estado in ('activa','pausada','terminada')),
  notas               text,
  creado              timestamptz not null default now(),
  editado             timestamptz not null default now()
);

-- 5. Consultas de clientes
create table if not exists public.consultas (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null,
  telefono       text,
  propiedad_id   text references public.propiedades(id) on delete set null,
  origen         text check (origen in ('WhatsApp','Marketplace','Instagram','Facebook','InfoCasas','Clasipar','Pauta','Referido','Oficina','Otro')),
  etapa          text not null default 'nueva' check (etapa in ('nueva','contactado','visita','negociación','cerrada','perdida')),
  presupuesto    text,
  proximo_paso   text,
  proximo_fecha  date,
  responsable    text,
  notas          text,
  creado         timestamptz not null default now(),
  editado        timestamptz not null default now()
);

-- Triggers, permisos y reglas de acceso de las tablas nuevas
do $$
declare t text;
begin
  foreach t in array array['tareas','publicaciones','pautas','consultas'] loop
    execute format('drop trigger if exists %1$s_editado on public.%1$s', t);
    execute format('create trigger %1$s_editado before update on public.%1$s for each row execute function public.tocar_editado_simple()', t);
    execute format('grant select, insert, update, delete on public.%1$s to authenticated', t);
    execute format('alter table public.%1$s enable row level security', t);
    execute format('drop policy if exists "equipo lee %1$s" on public.%1$s', t);
    execute format('create policy "equipo lee %1$s" on public.%1$s for select to authenticated using (public.es_equipo())', t);
    execute format('drop policy if exists "editores cambian %1$s" on public.%1$s', t);
    execute format('create policy "editores cambian %1$s" on public.%1$s for all to authenticated using (public.es_editor()) with check (public.es_editor())', t);
  end loop;
end $$;

create index if not exists tareas_vence_idx on public.tareas (estado, vence);
create index if not exists publicaciones_prop_idx on public.publicaciones (propiedad_id);
create index if not exists consultas_etapa_idx on public.consultas (etapa, proximo_fecha);
