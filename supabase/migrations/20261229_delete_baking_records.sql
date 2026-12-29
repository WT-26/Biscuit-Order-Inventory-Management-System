-- BiscuitFlow: safely delete incorrect baking history without corrupting completed-order allocations.
-- Run ONCE in the BiscuitFlow Supabase SQL Editor after backing up the database.
-- Existing baking event records do not store historic per-ingredient deductions;
-- deleting a record intentionally DOES NOT put recipe ingredients back into stock.
-- Correct ingredient inventory separately if the event was a test entry.
create or replace function public.delete_biscuit_baking_event(p_event_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
 v_owner uuid:=auth.uid();
 v_event public.biscuit_baking_events%rowtype;
 v_recorded bigint;
 v_allocated bigint;
begin
 if v_owner is null or not public.is_bakery_admin() then
  raise exception 'Admin access required';
 end if;
 if p_event_id is null then
  raise exception 'Select a baking record';
 end if;

 -- Match the locking strategy used by record_baked_cans and order completion.
 perform pg_advisory_xact_lock(hashtext(v_owner::text));

 select * into v_event from public.biscuit_baking_events
 where owner_id=v_owner and id=p_event_id
 for update;
 if not found then
  raise exception 'Baking record not found';
 end if;

 select coalesce(sum(cans),0) into v_recorded
 from public.biscuit_baking_events
 where owner_id=v_owner and recipe_id=v_event.recipe_id;

 select coalesce(sum(cans),0) into v_allocated
 from public.biscuit_baking_allocations
 where owner_id=v_owner and recipe_id=v_event.recipe_id;

 if v_recorded-v_event.cans<v_allocated then
  raise exception 'Cannot delete: % cans are allocated to completed orders; only % would remain',
   v_allocated,v_recorded-v_event.cans;
 end if;

 delete from public.biscuit_baking_events
 where owner_id=v_owner and id=p_event_id;

 return p_event_id;
end;
$$;
revoke all on function public.delete_biscuit_baking_event(uuid) from public,anon;
grant execute on function public.delete_biscuit_baking_event(uuid) to authenticated;
