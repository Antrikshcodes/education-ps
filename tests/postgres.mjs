export async function setupSupabase(db, a, b) {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    grant usage on schema auth,storage to anon,authenticated,service_role;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
    insert into auth.users values ('${a}',null),('${b}',null);
    create table storage.buckets(id text primary key, name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to authenticated,anon,service_role;
    create policy existing_permissive on storage.objects for all using(true) with check(true);
  `);
}
