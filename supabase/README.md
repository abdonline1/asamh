# Supabase setup for ASAMH Pro and leaderboards

The browser uses only the Supabase publishable key. Never put the Supabase service-role key in website files.

## One-time setup

1. In the Supabase SQL Editor for the existing ASAMH project, run `migrations/20261218140000_pro_access_and_global_leaderboards.sql`.
2. Sign in to ASAMH with the account that should manage Pro members.
3. In the SQL Editor, replace the email below with that account's email and run the statement:

   ```sql
   insert into public.asamh_admins (user_id)
   select id from auth.users
   where lower(email) = lower('YOUR_ADMIN_EMAIL')
   on conflict (user_id) do nothing;
   ```

4. Install the Supabase CLI and deploy the admin function:

   ```sh
   supabase link --project-ref dotdxvqfziryznnwmars
   supabase functions deploy manage-pro-access
   ```

   Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Keep the service-role key in Supabase; it must never be added to GitHub.
5. Publish the site from `main` with GitHub Pages over HTTPS. The Pro check requires an online Supabase session when opening Formula Racer.

## Managing members

Sign in to the ASAMH admin account, open the **Pro** page, then use **Pro verwalten**. Enter the member's registered email and choose **Freischalten**, **Status prüfen**, or **Pro entfernen**. The Edge Function verifies the signed-in account against `asamh_admins` before it uses its server-only service key.

## Leaderboard behavior

The ASAMH board stores one best score per account per game. A result only replaces the stored score when it is higher. Formula Racer stores one best time per account; a result only replaces it when the time is faster. The Formula Racer submission function also checks active Pro membership, so bypassing the game's browser gate does not grant leaderboard write access. Both boards are readable publicly, but writes go through authenticated database functions.

Scores are associated with signed-in accounts. The static browser games cannot fully prevent a determined user from altering client-side gameplay, so these boards are account-scoped but are not an anti-cheat guarantee.
