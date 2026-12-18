begin;

-- Phase 3 already has pending, processing, ready and failed plus a timestamp trigger.
alter table public.documents
  add column page_count integer check (page_count > 0),
  add column extracted_text text check (char_length(extracted_text) <= 1000000),
  add column processing_error text check (char_length(processing_error) <= 500);

-- Existing SELECT RLS protects metadata and extracted text together. Prevent
-- direct client writes from bypassing validation or orphaning private files.
revoke insert, update, delete on public.documents from public, anon, authenticated;
grant update (title, subject, progress) on public.documents to authenticated;
grant select, insert, update, delete on public.documents to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('learnova-documents', 'learnova-documents', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Scope restrictive policies to this bucket, including on projects with
-- pre-existing permissive policies for authenticated or anonymous clients.
create policy learnova_pdf_read on storage.objects for select to authenticated
  using (bucket_id = 'learnova-documents' and exists (
    select 1 from public.documents d where d.user_id = (select auth.uid())
      and d.storage_path = storage.objects.name
      and storage.objects.name = d.user_id::text || '/' || d.id::text || '/source.pdf'
  ));
create policy learnova_pdf_anonymous on storage.objects as restrictive for select to anon
  using (bucket_id <> 'learnova-documents');
create policy learnova_pdf_isolation on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'learnova-documents' or (
    split_part(name, '/', 1) = (select auth.uid())::text and exists (
      select 1 from public.documents d where d.user_id = (select auth.uid())
        and d.storage_path = storage.objects.name
        and storage.objects.name = d.user_id::text || '/' || d.id::text || '/source.pdf'
    )
  ));
create policy learnova_pdf_insert on storage.objects as restrictive for insert to public
  with check (bucket_id <> 'learnova-documents');
create policy learnova_pdf_update on storage.objects as restrictive for update to public
  using (bucket_id <> 'learnova-documents') with check (bucket_id <> 'learnova-documents');
create policy learnova_pdf_delete on storage.objects as restrictive for delete to public
  using (bucket_id <> 'learnova-documents');

commit;
