# Mi Agenda

Lista de pendientes personal: anota rápido desde el celular, tacha lo hecho y velo también en la PC.
App web instalable (PWA) + Supabase (datos y login) + GitHub Pages (publicación).

## Puesta en marcha

1. **Supabase – tabla:** SQL Editor → New query → pega `supabase/schema.sql` → Run.
2. **Supabase – tu usuario:** Authentication → Users → Add user → Create new user (tu correo y una contraseña, marca "Auto Confirm User").
3. **Supabase – cerrar registros:** Authentication → Sign In / Providers → desactiva "Allow new users to sign up" (así nadie más puede crear cuenta).
4. **Config:** copia el *Project URL* y la *anon public key* (Project Settings → API) en `config.js`.
5. **Publicar:** sube esta carpeta a un repositorio de GitHub → Settings → Pages → Branch `main` / root → Save.
6. **Instalar:** abre la dirección de GitHub Pages en el celular → menú → "Agregar a pantalla de inicio".
