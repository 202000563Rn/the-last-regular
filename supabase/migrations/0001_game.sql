-- THE LAST REGULAR: rooms, moves and the authoritative rules.
-- Browsers can read the rooms they sit in and call the functions at the end.
-- They cannot write to any table.

create table public.tlr_boards (
  id text primary key,
  layout text not null check (layout ~ '^[#o]{25}$'),
  rules_version text not null,
  is_current boolean not null default false
);
create unique index tlr_one_current_board on public.tlr_boards (is_current) where is_current;

create table public.tlr_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  blue_uid uuid not null,
  gold_uid uuid,
  blue_name text,
  gold_name text,
  status text not null default 'waiting' check (status in ('waiting','active','complete')),
  layout text not null,
  rules_version text not null,
  game_no int not null default 1,
  ply int not null default 0,
  turn text check (turn in ('blue','gold')),
  shops text not null default repeat('.', 16) check (shops ~ '^[.BG]{16}$'),
  score_blue int not null default 0,
  score_gold int not null default 0,
  reached int not null default 0,
  closures int not null default 0,
  rematch_blue boolean not null default false,
  rematch_gold boolean not null default false,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (gold_uid is null or gold_uid <> blue_uid)
);
create index tlr_rooms_blue on public.tlr_rooms (blue_uid, created_at);

create table public.tlr_moves (
  room_id uuid not null references public.tlr_rooms(id) on delete cascade,
  game_no int not null,
  ply int not null,
  player text not null check (player in ('blue','gold')),
  site int not null check (site between 0 and 15),
  request_id uuid not null,
  closed int[] not null,
  score_blue int not null,
  score_gold int not null,
  reached int not null,
  created_at timestamptz not null default now(),
  primary key (room_id, game_no, ply),
  unique (room_id, request_id)
);

-- Heartbeats live apart from rooms so they do not trigger realtime traffic.
create table public.tlr_presence (
  room_id uuid not null references public.tlr_rooms(id) on delete cascade,
  seat text not null check (seat in ('blue','gold')),
  seen_at timestamptz not null default now(),
  primary key (room_id, seat)
);

alter table public.tlr_boards enable row level security;
alter table public.tlr_rooms enable row level security;
alter table public.tlr_moves enable row level security;
alter table public.tlr_presence enable row level security;

revoke all on public.tlr_boards, public.tlr_rooms, public.tlr_moves, public.tlr_presence from public, anon, authenticated;
grant select on public.tlr_rooms, public.tlr_moves to authenticated;

create policy "players read their rooms" on public.tlr_rooms for select to authenticated
  using ((select auth.uid()) in (blue_uid, gold_uid));
create policy "players read their moves" on public.tlr_moves for select to authenticated
  using (exists (select 1 from public.tlr_rooms r
                 where r.id = room_id and (select auth.uid()) in (r.blue_uid, r.gold_uid)));

-- ---------------------------------------------------------------- rules

-- Blocks around a site, as 1-based positions in the 25-character layout.
create function public.tlr_reach(p_site int) returns int[]
language sql immutable set search_path = '' as $$
  select array[b, b + 1, b + 5, b + 6] from (select (p_site / 4) * 5 + p_site % 4 + 1 as b) x
$$;

create function public.tlr_counts(p_shops text) returns int[]
language plpgsql immutable set search_path = '' as $$
declare n int[] := array_fill(0, array[25]); s int; b int;
begin
  for s in 0..15 loop
    if substr(p_shops, s + 1, 1) <> '.' then
      foreach b in array public.tlr_reach(s) loop n[b] := n[b] + 1; end loop;
    end if;
  end loop;
  return n;
end $$;

-- Place, close simultaneously, score. Raises when the placement is illegal.
create function public.tlr_resolve(p_layout text, p_shops text, p_player text, p_site int)
returns table (shops text, closed int[], score_blue int, score_gold int, reached int, finished boolean)
language plpgsql immutable set search_path = '' as $$
declare
  me text := case p_player when 'blue' then 'B' else 'G' end;
  n int[]; s int; b int; ok boolean := false; alive boolean;
  blue boolean[] := array_fill(false, array[25]);
  gold boolean[] := array_fill(false, array[25]);
begin
  if p_site is null or p_site not between 0 and 15 then raise exception 'no_such_site'; end if;
  if substr(p_shops, p_site + 1, 1) <> '.' then raise exception 'site_occupied'; end if;
  if length(p_shops) - length(replace(p_shops, me, '')) >= 6 then raise exception 'no_shops_left'; end if;

  n := public.tlr_counts(p_shops);
  foreach b in array public.tlr_reach(p_site) loop
    ok := ok or (substr(p_layout, b, 1) = '#' and n[b] = 0);
  end loop;
  if not ok then raise exception 'no_unreached_full_price'; end if;

  shops := overlay(p_shops placing me from p_site + 1 for 1);
  n := public.tlr_counts(shops);
  closed := '{}';
  for s in 0..15 loop
    if substr(shops, s + 1, 1) <> '.' then
      alive := false;
      foreach b in array public.tlr_reach(s) loop
        alive := alive or (substr(p_layout, b, 1) = '#' and n[b] = 1);
      end loop;
      if not alive then closed := closed || s; end if;
    end if;
  end loop;
  foreach s in array closed loop
    shops := overlay(shops placing '.' from s + 1 for 1);
  end loop;

  score_blue := 0; score_gold := 0; reached := 0; finished := true;
  for s in 0..15 loop
    foreach b in array public.tlr_reach(s) loop
      if substr(shops, s + 1, 1) = 'B' then blue[b] := true; end if;
      if substr(shops, s + 1, 1) = 'G' then gold[b] := true; end if;
    end loop;
  end loop;
  for b in 1..25 loop
    if substr(p_layout, b, 1) = '#' then
      finished := finished and (blue[b] or gold[b]);
    else
      score_blue := score_blue + blue[b]::int;
      score_gold := score_gold + gold[b]::int;
      reached := reached + (blue[b] or gold[b])::int;
    end if;
  end loop;
  return next;
end $$;

-- ---------------------------------------------------------------- rooms

create function public.tlr_clean_name(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(p, ''), '[[:cntrl:]<>]', '', 'g')), 24), '')
$$;

create function public.tlr_view(p_room uuid, p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'status', r.status, 'version', r.version,
    'seat', case p_uid when r.blue_uid then 'blue' when r.gold_uid then 'gold' end,
    'layout', r.layout, 'rulesVersion', r.rules_version,
    'gameNo', r.game_no, 'ply', r.ply, 'turn', r.turn, 'shops', r.shops,
    'scores', jsonb_build_object('blue', r.score_blue, 'gold', r.score_gold),
    'reached', r.reached, 'closures', r.closures,
    'moves', coalesce((select jsonb_agg(m.site order by m.ply) from public.tlr_moves m
                       where m.room_id = r.id and m.game_no = r.game_no), '[]'::jsonb),
    'rematch', jsonb_build_object('blue', r.rematch_blue, 'gold', r.rematch_gold),
    'players', jsonb_build_object(
      'blue', jsonb_build_object('seated', true, 'name', r.blue_name, 'online',
        exists (select 1 from public.tlr_presence p where p.room_id = r.id and p.seat = 'blue' and p.seen_at > now() - interval '12 seconds')),
      'gold', jsonb_build_object('seated', r.gold_uid is not null, 'name', r.gold_name, 'online',
        exists (select 1 from public.tlr_presence p where p.room_id = r.id and p.seat = 'gold' and p.seen_at > now() - interval '12 seconds'))))
  from public.tlr_rooms r where r.id = p_room
$$;

-- Locks the room and returns it only to someone seated in it.
create function public.tlr_my_room(p_code text) returns public.tlr_rooms
language plpgsql set search_path = '' as $$
declare r public.tlr_rooms;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into r from public.tlr_rooms where code = upper(btrim(p_code)) for update;
  if not found or auth.uid() not in (r.blue_uid, coalesce(r.gold_uid, r.blue_uid)) then
    raise exception 'not_in_room';
  end if;
  return r;
end $$;

create function public.tlr_touch(p_room uuid, p_seat text) returns void
language sql set search_path = '' as $$
  insert into public.tlr_presence (room_id, seat) values (p_room, p_seat)
  on conflict (room_id, seat) do update set seen_at = now()
$$;

create function public.tlr_create_room(p_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); b public.tlr_boards; room uuid; c text; raw bytea; i int;
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from public.tlr_rooms where blue_uid = uid and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_rooms';
  end if;
  select * into b from public.tlr_boards where is_current;
  if not found then raise exception 'no_board'; end if;
  loop
    raw := uuid_send(gen_random_uuid()); c := '';
    for i in 0..5 loop c := c || substr(abc, get_byte(raw, i) % 31 + 1, 1); end loop;
    insert into public.tlr_rooms (code, blue_uid, blue_name, layout, rules_version)
      values (c, uid, public.tlr_clean_name(p_name), b.layout, b.rules_version)
      on conflict (code) do nothing returning id into room;
    exit when room is not null;
  end loop;
  perform public.tlr_touch(room, 'blue');
  return public.tlr_view(room, uid);
end $$;

-- Takes the free seat, or returns the caller to the seat they already hold.
create function public.tlr_join_room(p_code text, p_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.tlr_rooms;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into r from public.tlr_rooms where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'room_not_found'; end if;
  if uid = r.blue_uid then perform public.tlr_touch(r.id, 'blue');
  elsif uid = r.gold_uid then perform public.tlr_touch(r.id, 'gold');
  elsif r.gold_uid is not null then raise exception 'room_full';
  else
    update public.tlr_rooms set gold_uid = uid, gold_name = public.tlr_clean_name(p_name),
      status = 'active', turn = 'blue', version = version + 1, updated_at = now() where id = r.id;
    perform public.tlr_touch(r.id, 'gold');
  end if;
  return public.tlr_view(r.id, uid);
end $$;

-- Current state; doubles as the heartbeat.
create function public.tlr_get_room(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.tlr_rooms;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into r from public.tlr_rooms where code = upper(btrim(p_code));
  if not found or uid not in (r.blue_uid, coalesce(r.gold_uid, r.blue_uid)) then raise exception 'not_in_room'; end if;
  perform public.tlr_touch(r.id, case uid when r.blue_uid then 'blue' else 'gold' end);
  return public.tlr_view(r.id, uid);
end $$;

-- The only way to change a game. The row lock serialises simultaneous requests;
-- p_ply rejects moves made against an old position; p_request makes retries safe.
create function public.tlr_play_move(p_code text, p_site int, p_game_no int, p_ply int, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); r public.tlr_rooms; me text; opp text; x record; nxt text;
begin
  r := public.tlr_my_room(p_code);
  me := case uid when r.blue_uid then 'blue' else 'gold' end;
  if p_request is null then raise exception 'bad_request'; end if;
  if exists (select 1 from public.tlr_moves m where m.room_id = r.id and m.request_id = p_request and m.player = me) then
    return public.tlr_view(r.id, uid);
  end if;
  if r.status = 'waiting' then raise exception 'waiting_for_opponent'; end if;
  if r.status = 'complete' then raise exception 'game_over'; end if;
  if p_game_no is distinct from r.game_no or p_ply is distinct from r.ply + 1 then raise exception 'stale_move'; end if;
  if r.turn <> me then raise exception 'not_your_turn'; end if;

  select * into x from public.tlr_resolve(r.layout, r.shops, me, p_site);
  opp := case me when 'blue' then 'gold' else 'blue' end;
  nxt := case when x.finished then null
    when length(x.shops) - length(replace(x.shops, case opp when 'blue' then 'B' else 'G' end, '')) >= 6 then me
    else opp end;

  insert into public.tlr_moves (room_id, game_no, ply, player, site, request_id, closed, score_blue, score_gold, reached)
    values (r.id, r.game_no, r.ply + 1, me, p_site, p_request, x.closed, x.score_blue, x.score_gold, x.reached);
  update public.tlr_rooms set shops = x.shops, ply = r.ply + 1, turn = nxt,
    status = case when x.finished then 'complete' else 'active' end,
    score_blue = x.score_blue, score_gold = x.score_gold, reached = x.reached,
    closures = r.closures + cardinality(x.closed), version = r.version + 1, updated_at = now()
    where id = r.id;
  perform public.tlr_touch(r.id, me);
  return public.tlr_view(r.id, uid);
end $$;

create function public.tlr_request_rematch(p_code text, p_game_no int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.tlr_rooms;
begin
  r := public.tlr_my_room(p_code);
  if p_game_no is distinct from r.game_no then return public.tlr_view(r.id, uid); end if;
  if r.status <> 'complete' then raise exception 'game_not_over'; end if;
  if uid = r.blue_uid then r.rematch_blue := true; else r.rematch_gold := true; end if;
  if r.rematch_blue and r.rematch_gold then
    update public.tlr_rooms set game_no = r.game_no + 1, ply = 0, turn = 'blue', status = 'active',
      shops = repeat('.', 16), score_blue = 0, score_gold = 0, reached = 0, closures = 0,
      rematch_blue = false, rematch_gold = false, version = r.version + 1, updated_at = now() where id = r.id;
  else
    update public.tlr_rooms set rematch_blue = r.rematch_blue, rematch_gold = r.rematch_gold,
      version = r.version + 1, updated_at = now() where id = r.id;
  end if;
  return public.tlr_view(r.id, uid);
end $$;

create function public.tlr_set_name(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.tlr_rooms;
begin
  r := public.tlr_my_room(p_code);
  update public.tlr_rooms set
    blue_name = case when uid = r.blue_uid then public.tlr_clean_name(p_name) else blue_name end,
    gold_name = case when uid = r.gold_uid then public.tlr_clean_name(p_name) else gold_name end,
    version = r.version + 1, updated_at = now() where id = r.id;
  return public.tlr_view(r.id, uid);
end $$;

-- ---------------------------------------------------------------- access

revoke execute on function
  public.tlr_reach(int), public.tlr_counts(text), public.tlr_resolve(text, text, text, int),
  public.tlr_clean_name(text), public.tlr_view(uuid, uuid), public.tlr_my_room(text), public.tlr_touch(uuid, text),
  public.tlr_create_room(text), public.tlr_join_room(text, text), public.tlr_get_room(text),
  public.tlr_play_move(text, int, int, int, uuid), public.tlr_request_rematch(text, int), public.tlr_set_name(text, text)
  from public, anon, authenticated;
grant execute on function
  public.tlr_create_room(text), public.tlr_join_room(text, text), public.tlr_get_room(text),
  public.tlr_play_move(text, int, int, int, uuid), public.tlr_request_rematch(text, int), public.tlr_set_name(text, text)
  to authenticated;

-- Supabase Realtime tells both players the moment a room changes.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tlr_rooms;
  end if;
end $$;
