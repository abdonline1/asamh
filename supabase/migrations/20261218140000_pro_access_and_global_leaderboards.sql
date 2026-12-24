create table if not exists public.asamh_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.asamh_pro_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  granted_at timestamptz not null default now()
);

create table if not exists public.asamh_game_highscores (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (game_id in ('color', 'speed', 'puzzle', 'football')),
  player_name text not null check (length(player_name) between 1 and 16),
  score bigint not null check (score >= 0 and score <= 1000000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

create table if not exists public.formula_racer_records (
  user_id uuid primary key references auth.users(id) on delete cascade,
  driver_name text not null check (length(driver_name) between 1 and 16),
  time_ms integer not null check (time_ms between 1000 and 1800000),
  updated_at timestamptz not null default now()
);

alter table public.asamh_admins enable row level security;
alter table public.asamh_pro_memberships enable row level security;
alter table public.asamh_game_highscores enable row level security;
alter table public.formula_racer_records enable row level security;

create policy "Users can read their own admin status"
  on public.asamh_admins for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can read their own Pro membership"
  on public.asamh_pro_memberships for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Anyone can read the global ASAMH leaderboard"
  on public.asamh_game_highscores for select
  to anon, authenticated
  using (true);

create policy "Anyone can read the global Formula Racer leaderboard"
  on public.formula_racer_records for select
  to anon, authenticated
  using (true);

revoke all on public.asamh_admins from anon, authenticated;
revoke all on public.asamh_pro_memberships from anon, authenticated;
revoke all on public.asamh_game_highscores from anon, authenticated;
revoke all on public.formula_racer_records from anon, authenticated;
grant select on public.asamh_admins to authenticated;
grant select on public.asamh_pro_memberships to authenticated;
grant select (game_id, player_name, score, updated_at)
  on public.asamh_game_highscores to anon, authenticated;
grant select (driver_name, time_ms, updated_at)
  on public.formula_racer_records to anon, authenticated;

create or replace function public.has_pro_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.asamh_pro_memberships membership
    where membership.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_asamh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.asamh_admins admin
    where admin.user_id = (select auth.uid())
  );
$$;

create or replace function public.submit_asamh_game_highscore(
  p_game_id text,
  p_score bigint,
  p_player_name text
)
returns table (updated boolean, best_score bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  safe_name text := left(trim(coalesce(p_player_name, '')), 16);
begin
  if current_user_id is null then
    raise exception 'Sign in to submit a leaderboard score' using errcode = '28000';
  end if;
  if p_game_id not in ('color', 'speed', 'puzzle', 'football') then
    raise exception 'Unknown game';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000000000 then
    raise exception 'Invalid score';
  end if;
  if safe_name = '' then
    safe_name := 'Player';
  end if;

  insert into public.asamh_game_highscores as current_record
    (user_id, game_id, player_name, score, updated_at)
  values
    (current_user_id, p_game_id, safe_name, p_score, now())
  on conflict (user_id, game_id) do update
    set player_name = excluded.player_name,
        score = excluded.score,
        updated_at = now()
    where excluded.score > current_record.score
  returning true, current_record.score into updated, best_score;

  if not found then
    select false, current_record.score
      into updated, best_score
      from public.asamh_game_highscores current_record
      where current_record.user_id = current_user_id
        and current_record.game_id = p_game_id;
  end if;

  return next;
end;
$$;

create or replace function public.submit_formula_racer_result(
  p_time_ms integer,
  p_driver_name text
)
returns table (updated boolean, best_time_ms integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  safe_name text := left(trim(coalesce(p_driver_name, '')), 16);
begin
  if current_user_id is null then
    raise exception 'Sign in to submit a Formula Racer time' using errcode = '28000';
  end if;
  if not exists (
    select 1
    from public.asamh_pro_memberships membership
    where membership.user_id = current_user_id
  ) then
    raise exception 'Pro access is required to submit a Formula Racer time' using errcode = '42501';
  end if;
  if p_time_ms is null or p_time_ms < 1000 or p_time_ms > 1800000 then
    raise exception 'Invalid race time';
  end if;
  if safe_name = '' then
    safe_name := 'Driver';
  end if;

  insert into public.formula_racer_records as current_record
    (user_id, driver_name, time_ms, updated_at)
  values
    (current_user_id, safe_name, p_time_ms, now())
  on conflict (user_id) do update
    set driver_name = excluded.driver_name,
        time_ms = excluded.time_ms,
        updated_at = now()
    where excluded.time_ms < current_record.time_ms
  returning true, current_record.time_ms into updated, best_time_ms;

  if not found then
    select false, current_record.time_ms
      into updated, best_time_ms
      from public.formula_racer_records current_record
      where current_record.user_id = current_user_id;
  end if;

  return next;
end;
$$;

revoke all on function public.has_pro_access() from public;
revoke all on function public.is_asamh_admin() from public;
revoke all on function public.submit_asamh_game_highscore(text, bigint, text) from public;
revoke all on function public.submit_formula_racer_result(integer, text) from public;
grant execute on function public.has_pro_access() to authenticated;
grant execute on function public.is_asamh_admin() to authenticated;
grant execute on function public.submit_asamh_game_highscore(text, bigint, text) to authenticated;
grant execute on function public.submit_formula_racer_result(integer, text) to authenticated;

notify pgrst, 'reload schema';
