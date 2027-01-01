-- Apply after 20270101_record_baking_batches.sql in the existing project, after backup.
-- Preserves all existing records. No historical ingredient amounts are guessed.
begin;
alter table public.biscuit_baking_events
 add column if not exists ingredient_snapshot jsonb,
 add column if not exists discarded_cans numeric not null default 0,
 add column if not exists discard_log jsonb not null default '[]'::jsonb;
alter table public.biscuit_baking_events drop constraint if exists valid_discarded_cans;
alter table public.biscuit_baking_events add constraint valid_discarded_cans
 check(discarded_cans>=0 and discarded_cans<=cans and discarded_cans=round(discarded_cans,2));

create or replace function public.record_baked_batches(p_recipe_id text,p_cans numeric,p_batches integer,p_note text default '')
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_id uuid; v_owner uuid:=auth.uid(); v_recipe public.biscuit_recipes%rowtype;
 v_batches integer; v_part jsonb; v_stock public.biscuit_stock%rowtype;
 v_needed numeric; v_factor numeric; v_stock_factor numeric;
 v_snapshot jsonb:='[]'::jsonb;
begin
 if v_owner is null or not public.is_bakery_admin() then raise exception 'Admin access required';end if;
 if p_recipe_id is null or p_cans is null or p_cans<=0 or p_cans>10000 or p_cans<>round(p_cans,2) then raise exception 'Enter a positive can count with up to 2 decimals';end if;
 if p_batches is null or p_batches<1 or p_batches>10000 then raise exception 'Enter a positive whole batch count (1 to 10000)';end if;
 if length(coalesce(p_note,''))>250 then raise exception 'Note too long';end if;
 -- Lock recipe, and serialize production & receiving transactions for this bakery.
 perform pg_advisory_xact_lock(hashtext(v_owner::text));
 select * into v_recipe from public.biscuit_recipes where owner_id=v_owner and id=p_recipe_id for update;
 if not found then raise exception 'Recipe not found';end if;
 if v_recipe.cans_per_batch is null or v_recipe.cans_per_batch<=0 then raise exception 'Invalid cans per batch';end if;
 -- Actual output can differ from expected recipe yield. Only batches drive ingredients.
 v_batches:=p_batches;
 if v_recipe.ingredients is null or jsonb_typeof(v_recipe.ingredients::jsonb)<>'array' or jsonb_array_length(v_recipe.ingredients::jsonb)=0 then raise exception 'Recipe ingredients are missing';end if;
 for v_part in select value from jsonb_array_elements(v_recipe.ingredients::jsonb) loop
   select * into v_stock from public.biscuit_stock
    where owner_id=v_owner and id=v_part->>'ingredientId' for update;
   if not found then raise exception 'Ingredient not in inventory: %',v_part->>'ingredientId';end if;
   if (v_part->>'quantity') is null or (v_part->>'quantity')::numeric<=0 then raise exception 'Invalid recipe ingredient amount';end if;
   if (v_part->>'unit') in ('g','kg') and v_stock.unit in ('g','kg') then
     v_factor:=case when v_part->>'unit'='kg' then 1000 else 1 end;
     v_stock_factor:=case when v_stock.unit='kg' then 1000 else 1 end;
   elsif (v_part->>'unit') in ('ml','L') and v_stock.unit in ('ml','L') then
     v_factor:=case when v_part->>'unit'='L' then 1000 else 1 end;
     v_stock_factor:=case when v_stock.unit='L' then 1000 else 1 end;
   elsif v_part->>'unit'='pcs' and v_stock.unit='pcs' then
     v_factor:=1; v_stock_factor:=1;
   else raise exception 'Incompatible units for %',v_stock.name;end if;
   v_needed:=((v_part->>'quantity')::numeric*v_batches*v_factor)/v_stock_factor;
   update public.biscuit_stock set quantity=quantity-v_needed
     where owner_id=v_owner and id=v_stock.id and quantity>=v_needed;
   if not found then raise exception 'Insufficient %: need % %, available % %',v_stock.name,v_needed,v_stock.unit,v_stock.quantity,v_stock.unit;end if;
   v_snapshot:=v_snapshot||jsonb_build_array(jsonb_build_object('ingredientId',v_stock.id,'unit',v_part->>'unit','perBatch',(v_part->>'quantity')::numeric));
 end loop;
 insert into public.biscuit_baking_events(owner_id,recipe_id,cans,batch_count,note,ingredient_snapshot)
 values(v_owner,p_recipe_id,p_cans,p_batches,coalesce(p_note,''),v_snapshot) returning id into v_id;
 return v_id;
end$$;
revoke all on function public.record_baked_batches(text,numeric,integer,text) from public,anon;
grant execute on function public.record_baked_batches(text,numeric,integer,text) to authenticated;


-- Correct actual output, record genuine wastage, or reverse an erroneous entire record.
create or replace function public.adjust_baking_record(p_event_id uuid,p_action text,
 p_cans numeric default null,p_batches integer default null,p_reason text default '')
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_owner uuid:=auth.uid(); v_event public.biscuit_baking_events%rowtype;
 v_stock public.biscuit_stock%rowtype; v_part jsonb;
 v_cans numeric; v_discarded numeric; v_batches integer; v_delta integer:=0;
 v_recorded numeric; v_allocated numeric; v_needed numeric;
 v_factor numeric; v_stock_factor numeric;
begin
 if v_owner is null or not public.is_bakery_admin() then raise exception 'Admin access required';end if;
 if p_action is null or p_action not in ('edit','discard','delete') then raise exception 'Invalid baking action';end if;
 perform pg_advisory_xact_lock(hashtext(v_owner::text));
 select * into v_event from public.biscuit_baking_events
 where owner_id=v_owner and id=p_event_id for update;
 if not found then raise exception 'Baking record not found';end if;
 v_cans:=v_event.cans; v_discarded:=v_event.discarded_cans; v_batches:=v_event.batch_count;
 if p_action='edit' then
   if p_cans is null or p_cans<=0 or p_cans>10000 or p_cans<>round(p_cans,2)
      or p_cans<v_discarded then raise exception 'Actual cans must be positive and at least the discarded amount';end if;
   v_cans:=p_cans;
   if p_batches is distinct from v_event.batch_count then
     if p_batches is null or p_batches<1 or p_batches>10000 then raise exception 'Enter a positive whole batch count';end if;
     if v_event.batch_count is null or v_event.ingredient_snapshot is null then
       raise exception 'Historical ingredient amounts unavailable; batch count cannot be corrected automatically';
     end if;
     v_delta:=p_batches-v_event.batch_count; v_batches:=p_batches;
   end if;
 elsif p_action='discard' then
   if p_cans is null or p_cans<=0 or p_cans>v_cans-v_discarded or p_cans<>round(p_cans,2)
      then raise exception 'Enter a positive discard quantity no greater than the remaining cans in this record';end if;
   if length(coalesce(p_reason,''))>250 then raise exception 'Reason too long';end if;
   v_discarded:=v_discarded+p_cans;
 else
   if v_event.batch_count is null or v_event.ingredient_snapshot is null then
     raise exception 'Historical ingredient amounts unavailable; this record cannot be automatically reversed';
   end if;
   v_delta:=-v_event.batch_count; v_cans:=0; v_discarded:=0;
 end if;
 select coalesce(sum(cans-discarded_cans),0) into v_recorded
 from public.biscuit_baking_events where owner_id=v_owner and recipe_id=v_event.recipe_id;
 select coalesce(sum(cans),0) into v_allocated
 from public.biscuit_baking_allocations where owner_id=v_owner and recipe_id=v_event.recipe_id;
 if v_recorded-(v_event.cans-v_event.discarded_cans)+(v_cans-v_discarded)<v_allocated then
   raise exception 'Cannot reduce available cans below % cans allocated to completed orders',v_allocated;
 end if;
 -- Stock adjustments always use the original recipe quantities, not the current recipe.
 if v_delta<>0 then
   if jsonb_typeof(v_event.ingredient_snapshot)<>'array' or jsonb_array_length(v_event.ingredient_snapshot)=0 then
     raise exception 'Original ingredient deduction unavailable';
   end if;
   for v_part in select value from jsonb_array_elements(v_event.ingredient_snapshot) loop
     select * into v_stock from public.biscuit_stock
     where owner_id=v_owner and id=v_part->>'ingredientId' for update;
     if not found then raise exception 'Original ingredient missing from inventory: %',v_part->>'ingredientId';end if;
     if (v_part->>'unit') in ('g','kg') and v_stock.unit in ('g','kg') then
       v_factor:=case when v_part->>'unit'='kg' then 1000 else 1 end;
       v_stock_factor:=case when v_stock.unit='kg' then 1000 else 1 end;
     elsif (v_part->>'unit') in ('ml','L') and v_stock.unit in ('ml','L') then
       v_factor:=case when v_part->>'unit'='L' then 1000 else 1 end;
       v_stock_factor:=case when v_stock.unit='L' then 1000 else 1 end;
     elsif (v_part->>'unit')='pcs' and v_stock.unit='pcs' then
       v_factor:=1;v_stock_factor:=1;
     else raise exception 'Original and current units are incompatible for %',v_stock.name;end if;
     v_needed:=(v_part->>'perBatch')::numeric*v_delta*v_factor/v_stock_factor;
     update public.biscuit_stock set quantity=quantity-v_needed
       where owner_id=v_owner and id=v_stock.id and quantity>=v_needed;
     if not found then raise exception 'Insufficient stock for %',v_stock.name;end if;
   end loop;
 end if;
 if p_action='delete' then
   delete from public.biscuit_baking_events where owner_id=v_owner and id=p_event_id;
 elsif p_action='discard' then
   update public.biscuit_baking_events set discarded_cans=v_discarded,
    discard_log=discard_log||jsonb_build_array(jsonb_build_object('cans',p_cans,'reason',coalesce(p_reason,''),'at',now()))
   where owner_id=v_owner and id=p_event_id;
 else
   update public.biscuit_baking_events set cans=v_cans,batch_count=v_batches
   where owner_id=v_owner and id=p_event_id;
 end if;
 return p_event_id;
end$$;
revoke all on function public.adjust_baking_record(uuid,text,numeric,integer,text) from public,anon;
grant execute on function public.adjust_baking_record(uuid,text,numeric,integer,text) to authenticated;

-- Older clients may still call delete; never allow an unsafe reversal.
create or replace function public.delete_biscuit_baking_event(p_event_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 return public.adjust_baking_record(p_event_id,'delete');
end$$;
revoke all on function public.delete_biscuit_baking_event(uuid) from public,anon;
grant execute on function public.delete_biscuit_baking_event(uuid) to authenticated;

create or replace function public.allocate_baking_on_order_completion()
returns trigger language plpgsql security definer set search_path='' as $$
declare item jsonb; v_recipe text; v_cans integer; v_required integer; v_produced numeric; v_consumed numeric;
begin
 if old.status=new.status then return new; end if;
 -- Serialize completion against other order updates from the same bakery.
 perform pg_advisory_xact_lock(hashtext(new.owner_id::text));
 if old.status='Completed' and new.status<>'Completed' then
  delete from public.biscuit_baking_allocations where owner_id=new.owner_id and order_id=new.id;
 end if;
 if new.status='Completed' and old.status<>'Completed' then
  for item in select value from jsonb_array_elements(coalesce(new.order_items,'[]'::jsonb)) loop
   v_recipe:=item->>'recipeId';
   if not (item ? 'cans') then
     raise exception 'Order has legacy piece quantities; update to cans before completing';
   end if;
   if (item->>'cans') !~ '^[0-9]+$' then raise exception 'Invalid can quantity in order'; end if;
   v_cans:=(item->>'cans')::integer;
   if v_cans<1 then raise exception 'Invalid can quantity'; end if;
   select coalesce(sum((elem->>'cans')::int),0) into v_required
   from jsonb_array_elements(new.order_items) elem where elem->>'recipeId'=v_recipe;
   if exists(select 1 from public.biscuit_baking_allocations where owner_id=new.owner_id and order_id=new.id and recipe_id=v_recipe) then continue;end if;
   select coalesce(sum(cans-discarded_cans),0) into v_produced from public.biscuit_baking_events
    where owner_id=new.owner_id and recipe_id=v_recipe;
   select coalesce(sum(cans),0) into v_consumed from public.biscuit_baking_allocations
    where owner_id=new.owner_id and recipe_id=v_recipe;
   if v_produced-v_consumed<v_required then
    raise exception 'Not enough baked cans for recipe %: need %, available %',v_recipe,v_required,v_produced-v_consumed;
   end if;
   insert into public.biscuit_baking_allocations(owner_id,order_id,recipe_id,cans)
    values(new.owner_id,new.id,v_recipe,v_required);
  end loop;
 end if;
 return new;
end$$;
notify pgrst, 'reload schema';
commit;
