-- Stuckato v0.15: pilot agreements. Run once in the Supabase SQL editor.
--
-- A family fills in the agreement on stuckato.app/pilot and presses Send. /api/agreement (service-role key) saves
-- it here and emails it to the addresses in practicigo_pilot_config. The browser never writes to these tables.
-- The pilot studio's teacher reads the list in the app and can add an agreement that arrived by message instead.
-- The studio and the email addresses live in practicigo_pilot_config, set once by hand (not in this public file).

create table if not exists public.practicigo_pilot_config (
  id int primary key default 1 check (id = 1),
  studio_id uuid references public.practicigo_studios(id),
  notify_to text[] not null default '{}'
);

create table if not exists public.practicigo_pilot_agreements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  studio_id uuid references public.practicigo_studios(id),
  who text not null check (who in ('parent', 'adult')),
  pupil_name text not null check (char_length(pupil_name) between 1 and 80),
  signer_name text not null check (char_length(signer_name) between 3 and 80),
  agree_taking_part boolean not null check (agree_taking_part),
  agree_recorded boolean not null check (agree_recorded),
  agree_sound boolean not null default false,
  page_version text not null default '',
  source text not null default 'page' check (source in ('page', 'message')),
  emailed boolean not null default false,
  withdrawn_at timestamptz
);

alter table public.practicigo_pilot_config enable row level security;
alter table public.practicigo_pilot_agreements enable row level security;
revoke all on public.practicigo_pilot_config from anon, authenticated;
revoke all on public.practicigo_pilot_agreements from anon;
revoke insert, update, delete on public.practicigo_pilot_agreements from authenticated;
grant select on public.practicigo_pilot_agreements to authenticated;

drop policy if exists "pilot agreements: teacher reads own studio" on public.practicigo_pilot_agreements;
create policy "pilot agreements: teacher reads own studio" on public.practicigo_pilot_agreements for select to authenticated
  using (studio_id = public.practicigo_my_studio() and public.practicigo_my_role() = 'teacher');

-- Is the signed-in teacher's studio the pilot studio? (The app shows the agreements list and the gate only then.)
create or replace function public.practicigo_is_pilot_studio() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.practicigo_pilot_config where studio_id = public.practicigo_my_studio())
$$;
grant execute on function public.practicigo_is_pilot_studio() to authenticated;

-- An agreement that came by email or WhatsApp instead of the button: the teacher records it.
create or replace function public.practicigo_add_agreement(pupil text, signer text, adult boolean, sound boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if public.practicigo_my_role() is distinct from 'teacher' then raise exception 'teachers only'; end if;
  insert into public.practicigo_pilot_agreements (studio_id, who, pupil_name, signer_name, agree_taking_part, agree_recorded, agree_sound, page_version, source)
  values (public.practicigo_my_studio(), case when adult then 'adult' else 'parent' end, left(trim(pupil), 80), left(trim(signer), 80), true, true, coalesce(sound, false), 'by message', 'message')
  returning id into new_id;
  return new_id;
end $$;

-- A family changed their mind: mark it withdrawn (kept as a record, never counted).
create or replace function public.practicigo_withdraw_agreement(aid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.practicigo_my_role() is distinct from 'teacher' then raise exception 'teachers only'; end if;
  update public.practicigo_pilot_agreements set withdrawn_at = now()
  where id = aid and studio_id = public.practicigo_my_studio() and withdrawn_at is null;
end $$;

revoke execute on function public.practicigo_add_agreement(text, text, boolean, boolean) from anon, public;
revoke execute on function public.practicigo_withdraw_agreement(uuid) from anon, public;
grant execute on function public.practicigo_add_agreement(text, text, boolean, boolean) to authenticated;
grant execute on function public.practicigo_withdraw_agreement(uuid) to authenticated;
