-- Fabric: AI visit summaries. Run after schema.sql (Supabase SQL editor, once).
--
-- How it works:
--   * At a visit, the clinic asks the patient for consent to record, then records.
--   * The recording becomes text in the browser, the visit-summary Edge Function asks Claude for a draft,
--     and the clinician checks and edits it.
--   * Only the approved summary is stored here. Audio is never stored, and the transcript is
--     kept only if the clinic chooses to (off by default).
--   * The patient reads their own notes; the clinic can add notes only while it has an approved,
--     unexpired consent from that patient's check-in.

create table if not exists public.visit_notes (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients (id) on delete cascade,
  clinic_id    uuid not null references public.clinics (id) on delete cascade,
  clinic_name  text not null,
  request_id   uuid references public.consent_requests (id) on delete set null,
  created_by   uuid not null references auth.users (id) on delete cascade,
  clinician    text not null,
  note         jsonb not null,
  consent_at   timestamptz not null,
  created_at   timestamptz not null default now()
);
create index if not exists visit_notes_patient_idx on public.visit_notes (patient_id, created_at desc);
alter table public.visit_notes enable row level security;

drop policy if exists "patient reads own visit notes" on public.visit_notes;
create policy "patient reads own visit notes" on public.visit_notes for select to authenticated
  using (patient_id = (select auth.uid()));
drop policy if exists "clinic reads notes it wrote" on public.visit_notes;
create policy "clinic reads notes it wrote" on public.visit_notes for select to authenticated
  using (public.is_clinic_member(clinic_id));

-- No direct writes: the clinic goes through save_visit_note below.
revoke all on public.visit_notes from anon, authenticated;
grant select on public.visit_notes to authenticated;

-- Used by the Edge Function before it spends anything on a summary:
-- is the caller staff at the clinic that holds an open consent for this check-in?
create or replace function public.can_record_visit(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consent_requests r
     where r.id = p_request and r.status = 'approved' and r.expires_at > now()
       and public.is_clinic_member(r.clinic_id))
$$;

-- Clinic: save the clinician-approved summary to the patient's record. Logged for the patient.
create or replace function public.save_visit_note(p_request uuid, p_clinician text, p_consent_at timestamptz, p_note jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.consent_requests%rowtype;
  v_id uuid;
begin
  select * into r from public.consent_requests where id = p_request;
  if not found or not public.is_clinic_member(r.clinic_id) then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if r.status <> 'approved' or r.expires_at <= now() then
    raise exception 'Access to this patient has ended' using errcode = '42501';
  end if;
  if p_consent_at is null or p_consent_at > now() + interval '5 minutes' then
    raise exception 'Recording consent is missing';
  end if;
  if jsonb_typeof(p_note) <> 'object' or coalesce(p_note ->> 'patientSummary', '') = '' then
    raise exception 'The summary is empty';
  end if;
  if octet_length(p_note::text) > 60000 then
    raise exception 'The summary is too long';
  end if;

  insert into public.visit_notes (patient_id, clinic_id, clinic_name, request_id, created_by, clinician, note, consent_at)
  values (r.patient_id, r.clinic_id, r.clinic_name, r.id, auth.uid(),
          left(coalesce(nullif(trim(p_clinician), ''), 'Your clinician'), 120), p_note, p_consent_at)
  returning id into v_id;

  insert into public.access_log (patient_id, actor, detail)
  values (r.patient_id, r.clinic_name, 'Added a visit summary (recorded with your consent)');
  return v_id;
end $$;

revoke all on function public.can_record_visit(uuid) from public, anon;
revoke all on function public.save_visit_note(uuid, text, timestamptz, jsonb) from public, anon;
grant execute on function public.can_record_visit(uuid) to authenticated;
grant execute on function public.save_visit_note(uuid, text, timestamptz, jsonb) to authenticated;
