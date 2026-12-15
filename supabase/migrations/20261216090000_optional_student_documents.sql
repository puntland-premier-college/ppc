-- Student admission documents become optional.
--
-- Registration used to be refused (trigger admission_records_require_documents) unless the
-- admission had a photo, certificate and transcript (plus transfer documents for transfers).
-- PPC now registers students with or without uploaded documents, so the requirement is removed.
--
-- Unchanged: documents that ARE uploaded keep their storage RLS, and the delete guard
-- (admission_documents_delete_guard) still protects photo/certificate/transcript files of a
-- registered admission from being removed.

drop trigger if exists admission_records_require_documents on public.admission_records;
drop function if exists public.enforce_admission_registered_documents();

-- Online applications: documents are optional too. finish_online_application no longer refuses
-- an application with missing documents; it only closes the upload window and returns the
-- reference. Everything else (token check, upload window) is unchanged.
create or replace function public.finish_online_application(p_id uuid, p_token text)
returns text
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_ref text;
begin
  if not public.online_application_upload_open(p_id, p_token) then
    raise exception 'upload_closed' using errcode = '42501';
  end if;
  select r.reference into v_ref from public.admission_records r where r.id = p_id;

  update public.admission_records
     set submitted_at = now(), upload_token = null
   where id = p_id;
  return v_ref;
end;
$$;
