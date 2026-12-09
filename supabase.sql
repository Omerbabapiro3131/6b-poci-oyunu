-- Yönetici: maçtan atma + mesaj. Hepsini kopyala, SQL Editor'e yapıştır, RUN.

create table if not exists public.admin_msgs (
  id bigint generated always as identity primary key,
  to_id text,                                  -- null = herkese
  body text not null check (char_length(body) between 1 and 120),
  created_at timestamptz not null default now()
);
alter table public.admin_msgs enable row level security;
revoke all on public.admin_msgs from anon;
alter table public.players add column if not exists last_msg bigint not null default 0;


create or replace function public.presence(p_id text, p_token text, p_name text)
returns json language plpgsql security definer set search_path = public as $fn$
declare
  v_name text;
  v_p public.players;
  v_max bigint;
  v_msgs json;
begin
  if p_id is null or char_length(p_id) < 1 or p_token is null or char_length(p_token) < 16 then
    raise exception 'INVALID_TOKEN';
  end if;
  select coalesce(max(id), 0) into v_max from public.admin_msgs;
  select * into v_p from public.players where player_id = p_id;
  if not found then
    v_name := left(trim(coalesce(p_name, '')), 15);
    if char_length(v_name) < 2 then raise exception 'INVALID_NAME'; end if;
    -- başkasının skor kaydına sahip çıkmayı engelle
    if exists (select 1 from public.scores where player_id = p_id and token is not null and token <> left(p_token, 64)) then
      raise exception 'INVALID_TOKEN';
    end if;
    insert into public.players (player_id, name, token, last_msg) values (left(p_id, 64), v_name, left(p_token, 64), v_max)
      on conflict (player_id) do nothing;
  else
    if v_p.token is distinct from left(p_token, 64) then raise exception 'INVALID_TOKEN'; end if;
    update public.players set last_seen = now() where player_id = p_id;
  end if;

  select * into v_p from public.players where player_id = p_id;
  select coalesce(json_agg(body order by id), '[]'::json) into v_msgs
    from public.admin_msgs
   where id > v_p.last_msg and (to_id = p_id or to_id is null);
  if v_max > v_p.last_msg then
    update public.players set last_msg = v_max where player_id = p_id;
  end if;

  return json_build_object(
    'now', public._now_ms(),
    'name', v_p.name,
    'elo', v_p.elo,
    'wins', v_p.wins,
    'losses', v_p.losses,
    'admin_msgs', v_msgs,
    'freq', (select count(*) from public.friends where addressee = p_id and status = 'pending'),
    'incoming', coalesce((
      select json_agg(json_build_object('id', d.id, 'from_id', d.challenger, 'from', pl.name) order by d.id)
        from public.duels d join public.players pl on pl.player_id = d.challenger
       where d.opponent = p_id and d.status = 'pending' and d.created_at > now() - interval '60 seconds'
    ), '[]'::json)
  );
end;
$fn$;
revoke all on function public.presence(text, text, text) from public;
grant execute on function public.presence(text, text, text) to anon;

create or replace function public.admin_scores(p_pass text, p_action text, p_id text, p_name text)
returns json language plpgsql security definer set search_path = public as $fn$
declare
  v_name text;
begin
  if p_pass is distinct from 'DATABASEDE GİZLİ BURAYA KOYAMAM' then
    perform pg_sleep(0.5);
    raise exception 'ADMIN_PASSWORD' using errcode = '28000';
  end if;
  if p_action = 'check' then
    return json_build_object('ok', true);
  end if;
  if p_id is null or char_length(p_id) < 1 then
    raise exception 'INVALID_ID';
  end if;
  if p_action = 'delete' then
    delete from public.scores where player_id = p_id;
    delete from public.players where player_id = p_id;
    return json_build_object('ok', true);
  end if;
  if p_action = 'rename' then
    v_name := left(trim(p_name), 15);
    if v_name is null or char_length(v_name) < 2 then
      raise exception 'INVALID_NAME';
    end if;
    update public.scores set name = v_name, updated_at = now() where player_id = p_id;
    update public.players set name = v_name where player_id = p_id;
    return json_build_object('ok', true);
  end if;
  if p_action = 'set_elo' then
    update public.players set elo = greatest(0, least(99999, p_name::int)) where player_id = p_id;
    return json_build_object('ok', true);
  end if;
  if p_action = 'reset_elo' then
    update public.players set elo = 1000, wins = 0, losses = 0 where player_id = p_id;
    return json_build_object('ok', true);
  end if;
  if p_action = 'kick' then
    update public.duels set status = 'cancelled'
     where status in ('pending', 'active') and (challenger = p_id or opponent = p_id);
    return json_build_object('ok', true);
  end if;
  if p_action = 'say' then
    v_name := left(trim(coalesce(p_name, '')), 120);
    if char_length(v_name) < 1 then
      raise exception 'INVALID_NAME';
    end if;
    insert into public.admin_msgs (to_id, body) values (case when p_id = '*' then null else p_id end, v_name);
    return json_build_object('ok', true);
  end if;
  raise exception 'UNKNOWN_ACTION';
end;
$fn$;

revoke all on function public.admin_scores(text, text, text, text) from public;
grant execute on function public.admin_scores(text, text, text, text) to anon;

notify pgrst, 'reload schema';
