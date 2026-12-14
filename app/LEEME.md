# 3M Consultora by Triada (panel interno)

App web instalable (PWA) para el equipo: https://catalogopropiedades.github.io/catalogo/app/
Se entra con correo y contraseña. Solo entran los que están en la tabla `equipo` y tienen el usuario confirmado. Cada uno cambia su contraseña en "Mi contraseña". Si alguien la olvida, puede entrar con un link por correo (cuenta para el límite de correos de Supabase).

## Qué tiene
| Pantalla | Para qué |
| --- | --- |
| Inicio | Resumen del día: tareas que vencen, consultas a seguir, publicaciones para renovar, pautas activas, fichas incompletas y embudo de consultas. |
| Propiedades | Crear, editar, archivar y subir fotos. Lo que se guarda aparece solo en el catálogo público. Desde cada ficha: publicaciones, consultas y tareas de esa propiedad, link directo a la ficha del catálogo y el generador. |
| Generador | Flyer cuadrado 1080×1080 y vertical 1080×1920 (sin logo ni teléfono), texto para Marketplace, caption IG/FB, historia (≤120) y mensaje de WhatsApp con el link. |
| Tareas | Qué hay que hacer, quién y para cuándo. Botón "Hecha". |
| Consultas | Quién preguntó, por qué propiedad, de dónde vino y en qué etapa está (nueva → contactado → visita → negociación → cerrada/perdida). Botón de WhatsApp. |
| Publicaciones | Dónde está publicada cada propiedad (Marketplace, InfoCasas, Clasipar, IG, FB, estados) y cuándo toca renovar. Botón "Renovada hoy". |
| Pautas | Pautas de Meta Ads: fechas, presupuesto diario, gasto, mensajes y costo por mensaje. |
| Equipo | Quién entra y con qué rol (admin, editor, lector). |

## Archivos
- `index.html`: pantallas. `app.css`: estilos. `app.js`: lógica.
- `config.js`: URL y publishable key de Supabase (son públicas; nunca pegar una secret key).
- `manifest.webmanifest` y `sw.js`: para instalarla en el celular ("Agregar a la pantalla de inicio").
- Base de datos: carpeta `../supabase/` (ver su LEEME.md).

## Cómo se publica
GitHub Pages publica la rama `main`. Cada cambio va por PR y lo aprueba el dueño de la cuenta.
