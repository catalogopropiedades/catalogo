# Puesta en marcha de Supabase (proyecto "triada")

1. **SQL Editor → New query:** pegá todo `schema.sql` y tocá Run. Después hacé lo mismo con `seed.sql` (carga las 53 propiedades) y con `schema-gestion.sql` (tareas, consultas, publicaciones, pautas y el rol de solo lectura). Si la base ya estaba andando, alcanza con correr `schema-gestion.sql`: no borra nada.
2. **Authentication → Sign In / Providers:** desactivá "Allow new users to sign up". Así solo entra quien vos agregues.
3. **Authentication → Users → Add user → Send invitation:** invitá a Tobi, Marga y Carlos con su correo. Entran al panel con un link que les llega por correo, sin contraseña.
4. **SQL Editor:** habilitá a cada uno en el equipo (cambiá los correos):

```sql
insert into public.equipo (user_id, nombre, rol)
select id, 'Tobi', 'admin' from auth.users where email = 'correo-de-tobi@ejemplo.com';
insert into public.equipo (user_id, nombre, rol)
select id, 'Marga', 'editor' from auth.users where email = 'correo-de-marga@ejemplo.com';
insert into public.equipo (user_id, nombre, rol)
select id, 'Carlos', 'editor' from auth.users where email = 'correo-de-carlos@ejemplo.com';
```

5. **Settings → API:** copiá el Project URL y la anon / publishable key en `app/config.js`.

Listo: el panel queda en https://catalogopropiedades.github.io/catalogo/app/ y el catálogo público lee de la base. Si la base no responde, el catálogo muestra la última copia guardada en la página.

**Roles:** `admin` (todo), `editor` (carga y edita), `lector` (solo mira). Para cambiar un rol:
`update public.equipo set rol = 'lector' where nombre = 'Nombre';`

## Contraseñas (sin depender de correos)
El administrador pone una contraseña inicial a cada uno en **SQL Editor** (la escribe él, nunca en el chat ni en archivos):

```sql
update auth.users
set encrypted_password = extensions.crypt('CLAVE-INICIAL', extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(email_confirmed_at, now())
where email = 'correo@ejemplo.com';
```

Se la pasa a la persona en mano o por WhatsApp, y la persona la cambia apenas entra, en "Mi contraseña".
