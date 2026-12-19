begin;

-- Keep an exact next page even for PDFs longer than 100 pages. The original
-- percentage remains available to old clients. Neither field earns rewards.
alter table public.documents add column reading_page integer
  check (reading_page is null or (page_count is not null and reading_page between 1 and page_count));
grant update(reading_page) on public.documents to authenticated;

create function public.mark_pdf_read(p_document uuid,p_page integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  percent_read integer;
begin
  update public.documents
    set reading_page=least(page_count,p_page+1),
        progress=greatest(1,100*p_page/page_count)
    where user_id=auth.uid() and id=p_document and status='ready'
      and p_page between 1 and page_count
    returning progress into percent_read;
  return percent_read;
end;
$$;
revoke all on function public.mark_pdf_read(uuid,integer) from public,anon;
grant execute on function public.mark_pdf_read(uuid,integer) to authenticated;

-- Treat search text literally, including wildcards, accents and punctuation.
create function public.search_documents(p_query text)
returns table(id uuid,title text,status text)
language sql stable security invoker set search_path='' as $$
  select d.id,left(d.title,200),d.status from public.documents d
    where d.user_id=auth.uid() and char_length(p_query) between 1 and 80
      and (strpos(lower(d.title),lower(p_query))>0
        or strpos(lower(d.original_filename),lower(p_query))>0)
    order by d.created_at desc,d.id limit 8
$$;
revoke all on function public.search_documents(text) from public,anon;
grant execute on function public.search_documents(text) to authenticated;

commit;
