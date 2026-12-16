-- Cancellation log: who cancelled / reinstated a certificate, when, and why.
-- Run this ONCE in Supabase -> SQL Editor -> New query -> Run.
create table if not exists certificate_log (
  id             bigint generated always as identity primary key,
  certificate_id uuid not null references certificates(id) on delete cascade,
  action         text not null check (action in ('cancelled','reinstated')),
  reason         text not null default '',
  by_email       text not null default '',
  at             timestamptz not null default now()
);

-- The database fills in WHO and WHEN itself, so they cannot be faked from the browser.
create or replace function certificate_log_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.by_email := coalesce(lower(auth.jwt() ->> 'email'), '');
  new.at := now();
  return new;
end $$;

drop trigger if exists certificate_log_stamp on certificate_log;
create trigger certificate_log_stamp before insert on certificate_log
  for each row execute function certificate_log_stamp();

alter table certificate_log enable row level security;
drop policy if exists staff_read on certificate_log;
drop policy if exists staff_add  on certificate_log;
create policy staff_read on certificate_log for select to authenticated using (is_staff());
create policy staff_add  on certificate_log for insert to authenticated with check (is_staff());

-- read + add only: nobody can edit or delete log lines
grant select, insert on certificate_log to authenticated;
