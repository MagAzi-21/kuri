begin;

create table if not exists public.social_proof_gallery (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  image_path text,
  caption text,
  event_label text,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.social_proof_gallery enable row level security;

grant select on public.social_proof_gallery to anon, authenticated;
grant insert, update, delete on public.social_proof_gallery to authenticated;

drop policy if exists social_proof_gallery_public_read on public.social_proof_gallery;
create policy social_proof_gallery_public_read
  on public.social_proof_gallery
  for select
  to anon, authenticated
  using (true);

drop policy if exists social_proof_gallery_super_admin_all on public.social_proof_gallery;
create policy social_proof_gallery_super_admin_all
  on public.social_proof_gallery
  for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

insert into storage.buckets (id, name, public)
values ('social-proof-gallery', 'social-proof-gallery', true)
on conflict (id) do update set public = true;

drop policy if exists social_proof_storage_public_read on storage.objects;
create policy social_proof_storage_public_read
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'social-proof-gallery');

drop policy if exists social_proof_storage_super_admin_insert on storage.objects;
create policy social_proof_storage_super_admin_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'social-proof-gallery'
    and public.is_super_admin()
  );

drop policy if exists social_proof_storage_super_admin_delete on storage.objects;
create policy social_proof_storage_super_admin_delete
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'social-proof-gallery'
    and public.is_super_admin()
  );

commit;
