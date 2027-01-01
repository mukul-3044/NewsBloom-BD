begin;

-- Social publishing and push delivery queue
create table if not exists public.nb_news_integration_jobs (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  channel text not null check (
    channel in ('facebook','telegram','webpush')
  ),
  status text not null default 'pending' check (
    status in ('pending','processing','published','blocked','failed')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(story_id, channel)
);

create index if not exists nb_news_jobs_pending_idx
on public.nb_news_integration_jobs(status,next_attempt_at,created_at);

alter table public.nb_news_integration_jobs enable row level security;

revoke all on public.nb_news_integration_jobs
from public, anon, authenticated;

grant all on public.nb_news_integration_jobs to service_role;

-- Browser push subscriptions
create table if not exists public.nb_push_subscriptions (
  endpoint_hash text primary key,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nb_push_subscriptions enable row level security;

revoke all on public.nb_push_subscriptions
from public, anon, authenticated;

grant all on public.nb_push_subscriptions to service_role;

-- Admin-configurable advertising revenue rates
create table if not exists public.nb_ad_campaign_rates (
  campaign_id uuid primary key
    references public.ad_campaigns(id) on delete cascade,
  pricing_model text not null check (
    pricing_model in ('cpm','cpc')
  ),
  rate numeric(14,4) not null check (rate >= 0),
  currency text not null default 'BDT'
    check (currency in ('BDT','USD','EUR')),
  updated_at timestamptz not null default now()
);

alter table public.nb_ad_campaign_rates enable row level security;

revoke all on public.nb_ad_campaign_rates
from public, anon, authenticated, service_role;

-- Atomic job claiming: prevents concurrent workers claiming the same job.
create or replace function public.nb_claim_news_integration_jobs(
  p_limit integer default 10
)
returns table (
  job_id uuid,
  story_id uuid,
  channel text,
  attempts integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with candidates as (
    select j.id
    from public.nb_news_integration_jobs j
    where j.status = 'pending'
      and j.next_attempt_at <= now()
    order by j.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit,10),1),50)
  ),
  claimed as (
    update public.nb_news_integration_jobs j
    set status = 'processing',
        attempts = j.attempts + 1,
        updated_at = now()
    from candidates c
    where j.id = c.id
    returning j.id,j.story_id,j.channel,j.attempts
  )
  select c.id,c.story_id,c.channel,c.attempts
  from claimed c;
end;
$$;

revoke all on function public.nb_claim_news_integration_jobs(integer)
from public, anon, authenticated;

grant execute on function public.nb_claim_news_integration_jobs(integer)
to service_role;

-- Admin revenue calculation
create or replace function public.nb_admin_ad_revenue(
  p_days integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null
     or coalesce(public.current_user_role(),'') <> 'admin' then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_days is null or p_days not in (7,30,90) then
    raise exception 'Invalid period'
      using errcode = '22023';
  end if;

  with counts as (
    select
      e.campaign_id,
      count(*) filter (
        where e.event_type = 'impression'
      )::bigint as impressions,
      count(*) filter (
        where e.event_type = 'click'
      )::bigint as clicks
    from public.nb_ad_events e
    where e.occurred_at >= now() - make_interval(days => p_days)
    group by e.campaign_id
  ),
  base as (
    select
      c.id,
      c.name,
      c.advertiser_name,
      c.status,
      c.placement,
      coalesce(x.impressions,0)::bigint as impressions,
      coalesce(x.clicks,0)::bigint as clicks,
      r.pricing_model,
      r.rate,
      coalesce(r.currency,'BDT') as currency
    from public.ad_campaigns c
    left join counts x on x.campaign_id = c.id
    left join public.nb_ad_campaign_rates r on r.campaign_id = c.id
  ),
  calculated as (
    select *,
      case
        when pricing_model = 'cpm'
          then round((impressions::numeric / 1000) * rate,2)
        when pricing_model = 'cpc'
          then round(clicks::numeric * rate,2)
        else 0
      end as estimated_revenue,
      case
        when impressions > 0
          then round(clicks::numeric * 100 / impressions,2)
        else 0
      end as ctr
    from base
  )
  select jsonb_build_object(
    'days',p_days,
    'campaigns',
    coalesce(
      jsonb_agg(to_jsonb(calculated) order by impressions desc),
      '[]'::jsonb
    )
  )
  into result
  from calculated;

  return result;
end;
$$;

revoke all on function public.nb_admin_ad_revenue(integer)
from public, anon, authenticated, service_role;

grant execute on function public.nb_admin_ad_revenue(integer)
to authenticated;

create or replace function public.nb_admin_set_ad_rate(
  p_campaign_id uuid,
  p_pricing_model text,
  p_rate numeric,
  p_currency text default 'BDT'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
     or coalesce(public.current_user_role(),'') <> 'admin' then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_pricing_model not in ('cpm','cpc')
     or p_rate is null or p_rate < 0
     or p_rate > 1000000000
     or p_currency not in ('BDT','USD','EUR') then
    raise exception 'Invalid revenue rate'
      using errcode = '22023';
  end if;

  insert into public.nb_ad_campaign_rates(
    campaign_id,pricing_model,rate,currency,updated_at
  )
  values(
    p_campaign_id,p_pricing_model,p_rate,p_currency,now()
  )
  on conflict(campaign_id)
  do update set
    pricing_model = excluded.pricing_model,
    rate = excluded.rate,
    currency = excluded.currency,
    updated_at = now();
end;
$$;

revoke all on function public.nb_admin_set_ad_rate(uuid,text,numeric,text)
from public, anon, authenticated, service_role;

grant execute on function public.nb_admin_set_ad_rate(uuid,text,numeric,text)
to authenticated;

commit;
