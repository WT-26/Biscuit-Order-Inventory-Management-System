-- BiscuitFlow: draft orders and permanent per-bakery sequential order numbers.
-- IMPORTANT: Back up Supabase before applying. Execute this SQL in Supabase SQL Editor
-- BEFORE using the new admin confirmation UI. Deploying Next.js does NOT run migrations.
-- The existing text primary key id and all recipe, contact and baking foreign keys stay unchanged.
begin;

alter table public.biscuit_orders add column if not exists created_at timestamptz;
update public.biscuit_orders set created_at=coalesce(updated_at,now())
 where created_at is null;
alter table public.biscuit_orders alter column created_at set default now();
alter table public.biscuit_orders alter column created_at set not null;
alter table public.biscuit_orders add column if not exists order_number bigint;
alter table public.biscuit_orders add column if not exists confirmed_at timestamptz;

-- Initial schema's CHECK excludes Draft. Preserve all prior status values.
alter table public.biscuit_orders drop constraint if exists biscuit_orders_status_check;
alter table public.biscuit_orders add constraint biscuit_orders_status_check
 check(status in ('Draft','Pending','In Progress','Completed','Cancelled'));

-- Existing active/completed orders were effectively confirmed before this feature.
-- Assign them permanent numbers chronologically per owner, but do not consume
-- numbers for previously cancelled records without an existing confirmed number.
with existing_max as (
 select owner_id,coalesce(max(order_number),0) as last_number
 from public.biscuit_orders group by owner_id
), ranked as (
 select o.owner_id,o.id,
 row_number() over(partition by o.owner_id order by o.created_at,o.id) as row_number,
 m.last_number
 from public.biscuit_orders o join existing_max m on m.owner_id=o.owner_id
 where o.order_number is null and o.status in ('Pending','In Progress','Completed')
)
update public.biscuit_orders o
set order_number=r.last_number+r.row_number,
    confirmed_at=coalesce(o.confirmed_at,o.created_at)
from ranked r where o.owner_id=r.owner_id and o.id=r.id;

-- Confirmed cancelled orders keep a number forever. Drafts never receive one.
create unique index if not exists biscuit_orders_permanent_number_unique
 on public.biscuit_orders(owner_id,order_number)
 where order_number is not null;
alter table public.biscuit_orders drop constraint if exists biscuit_orders_positive_number;
alter table public.biscuit_orders add constraint biscuit_orders_positive_number
 check(order_number is null or order_number>0);
alter table public.biscuit_orders drop constraint if exists biscuit_orders_draft_has_no_number;
alter table public.biscuit_orders add constraint biscuit_orders_draft_has_no_number
 check(status<>'Draft' or order_number is null);

create table if not exists public.biscuit_order_counters(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 next_number bigint not null check(next_number>0)
);
alter table public.biscuit_order_counters enable row level security;
revoke all on public.biscuit_order_counters from anon,authenticated;
-- Only the SECURITY DEFINER trigger accesses these counters.
insert into public.biscuit_order_counters(owner_id,next_number)
select owner_id,max(order_number)+1 from public.biscuit_orders
where order_number is not null group by owner_id
on conflict(owner_id) do update
 set next_number=greatest(public.biscuit_order_counters.next_number,excluded.next_number);

create or replace function public.assign_biscuit_order_number()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_number bigint;
begin
 if tg_op='UPDATE' then
  -- A confirmed order number never changes, including after cancellation.
  if old.order_number is not null then
   if new.order_number is distinct from old.order_number then
    raise exception 'Confirmed order numbers are immutable';
   end if;
   if new.confirmed_at is distinct from old.confirmed_at then
    raise exception 'Confirmation timestamp is immutable';
   end if;
   if new.status='Draft' then
    raise exception 'Confirmed orders cannot return to Draft';
   end if;
   return new;
  end if;
  if new.order_number is not null then
   raise exception 'Order numbers must be assigned by the database';
  end if;
  if old.status='Draft' and new.status not in ('Draft','Pending','Cancelled') then
   raise exception 'Confirm a draft before starting or completing it';
  end if;
  if old.status='Cancelled' and new.status not in ('Cancelled','Pending') then
   raise exception 'Restore a cancelled draft to Pending first';
  end if;
 else
  -- Existing customer order RPC inserts WEB-* with status Pending.
  -- Make those requests Draft without replacing the existing RPC or its ID.
  if new.id like 'WEB-%' and new.status='Pending' then
   new.status:='Draft';
  end if;
  if new.order_number is not null or new.confirmed_at is not null then
   raise exception 'Order number and confirmation time are assigned by the database';
  end if;
 end if;
 if new.status='Draft' or new.status='Cancelled' then
  new.order_number:=null;
  new.confirmed_at:=null;
  return new;
 end if;
 if new.status not in ('Pending','In Progress','Completed') then
  raise exception 'Invalid confirmation status';
 end if;
 -- Each owner has a transaction-locked counter. Rollbacks never consume a
 -- number; simultaneous confirmations cannot get duplicate numbers.
 insert into public.biscuit_order_counters(owner_id,next_number)
 values(new.owner_id,2)
 on conflict(owner_id) do update
  set next_number=public.biscuit_order_counters.next_number+1
 returning next_number-1 into v_number;
 new.order_number:=v_number;
 new.confirmed_at:=now();
 return new;
end$$;
revoke all on function public.assign_biscuit_order_number() from public,anon,authenticated;
drop trigger if exists biscuit_order_assign_number on public.biscuit_orders;
create trigger biscuit_order_assign_number
 before insert or update of status,order_number,confirmed_at on public.biscuit_orders
 for each row execute function public.assign_biscuit_order_number();

create or replace function public.confirm_biscuit_order(p_order_id text)
returns table(order_number bigint, confirmed_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare v_owner uuid:=auth.uid();v_row public.biscuit_orders%rowtype;
begin
 if v_owner is null or not public.is_bakery_admin() then
  raise exception 'Admin access required';
 end if;
 select * into v_row from public.biscuit_orders o
 where o.owner_id=v_owner and o.id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_row.status<>'Draft' then raise exception 'Only draft orders can be confirmed'; end if;
 if jsonb_array_length(coalesce(v_row.order_items,'[]'::jsonb))=0 then
  raise exception 'Cannot confirm an order without biscuit items';
 end if;
 update public.biscuit_orders o
 set status='Pending'
 where o.owner_id=v_owner and o.id=p_order_id
 returning o.order_number,o.confirmed_at into v_row.order_number,v_row.confirmed_at;
 return query select v_row.order_number,v_row.confirmed_at;
end$$;
revoke all on function public.confirm_biscuit_order(text) from public,anon;
grant execute on function public.confirm_biscuit_order(text) to authenticated;

commit;
