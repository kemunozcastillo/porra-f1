-- Mueve la Porra de `public` a su propio esquema, `porra`.
--
-- El proyecto de Supabase pasa a alojar varios proyectos, uno por
-- esquema. `public` queda libre y cada app vive en el suyo, con sus
-- tablas, RLS, funciones y datos separados. Lo que sigue siendo común es
-- lo que Supabase no separa: los usuarios (`auth.users`), las claves de
-- API y las cuotas.
--
-- `set schema` no copia nada: reubica cada objeto con sus datos,
-- índices, claves foráneas, políticas y permisos. Las vistas y las
-- políticas guardan referencias internas a las tablas, no nombres, así
-- que siguen funcionando sin tocarlas.
--
-- Todo en una transacción: o se mueve entero o no se mueve nada.
--
-- DESPUÉS: en el panel, Project Settings → Data API → Exposed schemas,
-- añadir `porra`. Sin eso la API no ve el esquema y la web falla.

begin;

create schema if not exists porra;

-- Tipos primero: las columnas los referencian por identificador, así
-- que da igual el orden, pero así se lee de abajo arriba.
alter type public.tipo_gp      set schema porra;
alter type public.estado_gp    set schema porra;
alter type public.sesion       set schema porra;
alter type public.tipo_comodin set schema porra;

-- Tablas. Las secuencias que les pertenecen (gps.id) se mueven solas.
alter table public.perfiles      set schema porra;
alter table public.participantes set schema porra;
alter table public.gps           set schema porra;
alter table public.equipos       set schema porra;
alter table public.pilotos       set schema porra;
alter table public.compuestos    set schema porra;
alter table public.predicciones  set schema porra;
alter table public.resultados    set schema porra;
alter table public.puntajes      set schema porra;
alter table public.posiciones_gp set schema porra;
alter table public.comodines     set schema porra;

alter view public.clasificacion set schema porra;
alter view public.campeonato_f1 set schema porra;
alter view public.medallero     set schema porra;

-- Estas dos corren con privilegios elevados y nombran las tablas sin
-- esquema. Movidas sin más, dejarían de encontrar `participantes` y
-- `perfiles`, y con ellas fallaría toda política de RLS que las llama.
-- `pg_temp` al final impide que una tabla temporal suplante a las de
-- verdad, que es el riesgo clásico de una función con privilegios.
alter function public.mi_participante() set schema porra;
alter function public.soy_admin()       set schema porra;
alter function porra.mi_participante() set search_path = porra, pg_temp;
alter function porra.soy_admin()       set search_path = porra, pg_temp;

-- Acceso al esquema. Sólo `usage`: los permisos de cada tabla ya
-- viajaron con ella. Volver a dar `all on all tables` devolvería el
-- `update` completo sobre `perfiles` que se recortó por columnas, y con
-- él la posibilidad de que cualquiera se haga admin.
grant usage on schema porra to anon, authenticated, service_role;

-- Lo que se cree más adelante dentro de `porra` nace con permisos,
-- igual que en `public`. Quien restringe de verdad es RLS.
alter default privileges in schema porra grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema porra grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema porra grant all on routines  to anon, authenticated, service_role;

commit;

-- Comprobación: debería devolver los 22 objetos en `porra`, con las dos
-- secuencias, y nada de la Porra en `public`.
select n.nspname as esquema, c.relkind as tipo, c.relname as nombre
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public', 'porra') and c.relkind in ('r', 'v', 'S')
union all
select n.nspname, 'T', t.typname
  from pg_type t join pg_namespace n on n.oid = t.typnamespace
 where n.nspname in ('public', 'porra') and t.typtype = 'e'
union all
select n.nspname, 'F', p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname in ('public', 'porra') and p.proname in ('mi_participante', 'soy_admin')
order by 1, 2, 3;
