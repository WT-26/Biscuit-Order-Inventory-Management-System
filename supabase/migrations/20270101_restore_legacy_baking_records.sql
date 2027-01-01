-- Apply after 20270101_baking_record_adjustments.sql (and its prerequisites).
-- No records or inventory are modified by running this migration.
-- Legacy records have no historical ingredient snapshot; require explicit reviewed
-- confirmation of the current recipe and recorded batches before reversing.
begin;
do $migration_check$
begin
 if to_regprocedure('public.adjust_baking_record(uuid,text,numeric,integer,text)') is null
 or not exists (select 1 from information_schema.columns where table_schema='public'
   and table_name='biscuit_baking_events' and column_name='ingredient_snapshot') then
   raise exception 'Apply 20270101_baking_record_adjustments.sql first';
 end if;
end;
$migration_check$;
create or replace function public.restore_legacy_baking_record(
 p_event_id uuid, p_confirmed_preview jsonb default null
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_owner uuid:=auth.uid();
 v_event public.biscuit_baking_events%rowtype;
 v_recipe public.biscuit_recipes%rowtype;
 v_stock public.biscuit_stock%rowtype;
 v_part jsonb;
 v_snapshot jsonb:='[]'::jsonb;
 v_items jsonb:='[]'::jsonb;
 v_preview jsonb;
 v_per_batch numeric;
 v_factor numeric;
 v_stock_factor numeric;
 v_recorded numeric;
 v_allocated numeric;
begin
 if v_owner is null or not public.is_bakery_admin() then
   raise exception 'Admin access required';
 end if;
 perform pg_advisory_xact_lock(hashtext(v_owner::text));
 select * into v_event from public.biscuit_baking_events
 where owner_id=v_owner and id=p_event_id for update;
 if not found then raise exception 'Baking record not found';end if;
 if v_event.ingredient_snapshot is not null then
   raise exception 'This record already has original ingredient details; use standard restoration';
 end if;
 if v_event.batch_count is null or v_event.batch_count<1 then
   raise exception 'Historical batch count missing; automatic restoration unavailable';
 end if;
 select coalesce(sum(cans-discarded_cans),0) into v_recorded
 from public.biscuit_baking_events where owner_id=v_owner and recipe_id=v_event.recipe_id;
 select coalesce(sum(cans),0) into v_allocated
 from public.biscuit_baking_allocations where owner_id=v_owner and recipe_id=v_event.recipe_id;
 if v_recorded-(v_event.cans-v_event.discarded_cans)<v_allocated then
   raise exception 'Cannot delete: % cans are allocated to completed orders',v_allocated;
 end if;
 select * into v_recipe from public.biscuit_recipes
 where owner_id=v_owner and id=v_event.recipe_id for update;
 if not found then raise exception 'Recipe no longer exists';end if;
 if v_recipe.ingredients is null or jsonb_typeof(v_recipe.ingredients::jsonb)<>'array' then
   raise exception 'Current recipe ingredients unavailable';
 end if;
 if jsonb_array_length(v_recipe.ingredients::jsonb)=0 then
   raise exception 'Current recipe has no ingredients';
 end if;
 for v_part in select value from jsonb_array_elements(v_recipe.ingredients::jsonb) loop
   select * into v_stock from public.biscuit_stock
   where owner_id=v_owner and id=v_part->>'ingredientId' for update;
   if not found then raise exception 'Ingredient missing from inventory: %',v_part->>'ingredientId';end if;
   v_per_batch:=(v_part->>'quantity')::numeric;
   if v_per_batch is null or v_per_batch<=0 or v_per_batch::text in ('NaN','Infinity','-Infinity') then
     raise exception 'Invalid ingredient quantity for %',v_stock.name;
   end if;
   if (v_part->>'unit') in ('g','kg') and v_stock.unit in ('g','kg') then
      v_factor:=case when v_part->>'unit'='kg' then 1000 else 1 end;
      v_stock_factor:=case when v_stock.unit='kg' then 1000 else 1 end;
   elsif (v_part->>'unit') in ('ml','L') and v_stock.unit in ('ml','L') then
      v_factor:=case when v_part->>'unit'='L' then 1000 else 1 end;
      v_stock_factor:=case when v_stock.unit='L' then 1000 else 1 end;
   elsif (v_part->>'unit')='pcs' and v_stock.unit='pcs' then
      v_factor:=1;v_stock_factor:=1;
   else raise exception 'Incompatible units for %',v_stock.name;end if;
   v_snapshot:=v_snapshot||jsonb_build_array(jsonb_build_object(
     'ingredientId',v_stock.id,'unit',v_part->>'unit','perBatch',v_per_batch));
   v_items:=v_items||jsonb_build_array(jsonb_build_object(
     'ingredientId',v_stock.id,'name',v_stock.name,'unit',v_stock.unit,
     'quantity',trim_scale(v_per_batch*v_event.batch_count*v_factor/v_stock_factor)::text,
     'recipeUnit',v_part->>'unit','perBatch',trim_scale(v_per_batch)::text));
 end loop;
 v_preview:=jsonb_build_object('eventId',v_event.id,'cans',v_event.cans,
   'discardedCans',v_event.discarded_cans,'batches',v_event.batch_count,
   'ingredients',v_items);
 -- Preview is read-only. Confirmation is bound to the event and exact quantities.
 if p_confirmed_preview is null then return v_preview;end if;
 if p_confirmed_preview is distinct from v_preview then
   raise exception 'Recipe, units or record changed since preview; reopen and review before confirming';
 end if;
 -- Reuse the existing atomic, allocation-protected restoration. The temporary
 -- reconstruction and deletion both roll back if any stock adjustment fails.
 update public.biscuit_baking_events set ingredient_snapshot=v_snapshot
 where owner_id=v_owner and id=p_event_id;
 perform public.adjust_baking_record(p_event_id,'delete');
 return jsonb_build_object('deleted',true,'eventId',p_event_id);
end;
$$;
revoke all on function public.restore_legacy_baking_record(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.restore_legacy_baking_record(uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
