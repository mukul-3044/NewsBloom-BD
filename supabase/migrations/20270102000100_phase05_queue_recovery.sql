begin;

-- Quarantine stale processing jobs.
-- Never automatically republish an ambiguous external delivery.

create or replace function public.nb_quarantine_stale_news_integration_jobs(
  p_stale_minutes integer default 30
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_count integer;
begin
  if p_stale_minutes is null
     or p_stale_minutes < 30
     or p_stale_minutes > 1440 then
    raise exception 'Invalid stale timeout'
      using errcode = '22023';
  end if;

  update public.nb_news_integration_jobs
  set
    status = 'failed',
    last_error = left(
      'STALE_PROCESSING: Worker lease expired. Manual delivery reconciliation required before retry. '
      || coalesce(last_error, ''),
      500
    ),
    updated_at = now()
  where status = 'processing'
    and updated_at < now() - make_interval(mins => p_stale_minutes);

  get diagnostics affected_count = row_count;

  return affected_count;
end;
$$;

revoke all on function
  public.nb_quarantine_stale_news_integration_jobs(integer)
from public, anon, authenticated;

grant execute on function
  public.nb_quarantine_stale_news_integration_jobs(integer)
to service_role;

commit;
