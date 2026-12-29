-- BiscuitFlow: optional public biscuit jar photos, managed by bakery admins.
-- Apply once to the existing BiscuitFlow Supabase project (after backup).
-- No existing orders, recipes, images, prices, or stock are deleted.
alter table public.biscuit_recipes add column if not exists image_url text;
alter table public.biscuit_recipes drop constraint if exists biscuit_recipes_image_url_safe;
alter table public.biscuit_recipes add constraint biscuit_recipes_image_url_safe
 check(image_url is null or image_url = '' or (length(image_url) <= 2048 and image_url ~ '^https://[^[:space:]]+$'));

-- The catalog exposes only image URL, price, name and recipe ID; private recipes remain hidden.
-- Dropping is required because PostgreSQL cannot change OUT parameters via CREATE OR REPLACE.
drop function if exists public.guest_biscuit_catalog();
create function public.guest_biscuit_catalog()
returns table(id text,name text,price_per_can numeric,image_url text)
language sql stable security definer set search_path=''
as $$
 select r.id,r.name,r.price_per_can,r.image_url
 from public.biscuit_recipes r
 where r.is_published and r.price_per_can > 0
   and r.owner_id in (select a.user_id from public.bakery_admins a)
 order by r.name
 limit 100
$$;
revoke all on function public.guest_biscuit_catalog() from public;
grant execute on function public.guest_biscuit_catalog() to anon, authenticated;

-- Public read-only photos: clients can see jar images without seeing recipe ingredients.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('biscuit-photos','biscuit-photos',true,2097152,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
 public = true,
 file_size_limit = 2097152,
 allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- Only an authenticated bakery admin can upload into their own user-ID folder.
drop policy if exists "biscuit_photos_admin_insert" on storage.objects;
create policy "biscuit_photos_admin_insert" on storage.objects
 for insert to authenticated
 with check (
   bucket_id='biscuit-photos'
   and (select public.is_bakery_admin())
   and split_part(name,'/',1)=(select auth.uid())::text
 );
-- Images are deliberately append-only; removing a picture from a recipe
-- clears the URL, without deleting any shared or historical storage object.
