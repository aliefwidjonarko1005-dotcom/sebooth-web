-- Applied 2026-12-07 (migrations booth_daily_history + booth_daily_paper_used).
-- Per-day history of each booth, filled from the Booth Guard heartbeat (src/app/api/booth/heartbeat).
create table if not exists public.booth_daily (
  device_id uuid not null references public.booth_devices(id) on delete cascade,
  day date not null,
  sessions int not null default 0,
  paper_first int,
  paper_min int,
  paper_last int,
  paper_used int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (device_id, day)
);
alter table public.booth_daily enable row level security;
revoke all on public.booth_daily from anon, authenticated;

create or replace function public.booth_daily_note(p_device uuid, p_day date, p_sessions int, p_paper int)
returns void language sql as $$
  insert into public.booth_daily as d (device_id, day, sessions, paper_first, paper_min, paper_last)
  values (p_device, p_day, greatest(coalesce(p_sessions, 0), 0), p_paper, p_paper, p_paper)
  on conflict (device_id, day) do update set
    sessions = greatest(d.sessions, excluded.sessions),
    paper_first = coalesce(d.paper_first, excluded.paper_first),
    paper_min = least(coalesce(d.paper_min, excluded.paper_min), coalesce(excluded.paper_min, d.paper_min)),
    paper_used = d.paper_used + greatest(coalesce(d.paper_last - excluded.paper_last, 0), 0),
    paper_last = coalesce(excluded.paper_last, d.paper_last),
    updated_at = now();
$$;
revoke all on function public.booth_daily_note(uuid, date, int, int) from public, anon, authenticated;

-- Applied 2026-12-07 (migration booth_owner_sessions): owner session keys (see src/lib/boothSession.ts)
create table if not exists public.booth_sessions (
  device_id uuid not null references public.booth_devices(id) on delete cascade,
  public_key text not null,
  expires_at timestamptz not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  primary key (device_id, public_key)
);
alter table public.booth_sessions enable row level security;
revoke all on public.booth_sessions from anon, authenticated;
