-- BiscuitFlow: remove the customer order's variety and can caps.
-- Run in the existing BiscuitFlow Supabase SQL Editor after backup.
-- Patches the currently installed functions, preserving optional email, pricing,
-- order status, rate limits, permissions, and every existing data row.
begin;
do $migration$
declare
 def text;
 original text;
 catalog_def text;
begin
 select pg_get_functiondef(to_regprocedure('public.submit_guest_biscuit_order(text,text,text,date,jsonb)')) into def;
 if def is null then raise exception 'BiscuitFlow guest order function not found'; end if;
 original:=def;
 -- The expected conditions come from the existing guest-orders migrations.
 def:=replace(def,$patch$jsonb_array_length(p_items) not between 1 and 10$patch$,$patch$jsonb_array_length(p_items) = 0$patch$);
 def:=replace(def,$patch$Select 1 to 10 biscuit types$patch$,$patch$Select at least one biscuit type$patch$);
 def:=replace(def,$patch$^[0-9]{1,3}$$patch$,$patch$^[0-9]+$$patch$);
 def:=replace(def,$patch$v_quantity<1 or v_quantity>50$patch$,$patch$v_quantity<1$patch$);
 def:=replace(def,$patch$Quantity must be 1 to 50 cans$patch$,$patch$Quantity must be a positive whole number$patch$);
 def:=replace(def,$patch$v_total:=v_total+v_quantity::integer;$patch$,$patch$$patch$);
 def:=replace(def,$patch$if v_total>100 then raise exception 'Maximum 100 cans per order';end if;$patch$,$patch$$patch$);
 def:=replace(def,$patch$v_order_total numeric(10,2):=0$patch$,$patch$v_order_total numeric:=0$patch$);
 def:=replace(def,$patch$'cans',v_quantity::integer$patch$,$patch$'cans',v_quantity$patch$);
 if position('jsonb_array_length(p_items) = 0' in def)=0
    or position('^[0-9]+$' in def)=0
    or position('if v_quantity<1 then' in def)=0
    or position('v_quantity>50' in def)>0
    or position('v_total>100' in def)>0
    or position('1 and 10' in def)>0
    or position('Maximum 100 cans' in def)>0
    or position('v_total:=v_total+v_quantity::integer' in def)>0 then
  raise exception 'Unexpected guest order function definition; no changes applied. Review its quantity validation.';
 end if;
 if def<>original then execute def; end if;
 -- Remove the catalog's old 100-product query cap without changing its
 -- returned columns (including product photos), publication or price filters.
 select pg_get_functiondef(to_regprocedure('public.guest_biscuit_catalog()')) into catalog_def;
 if catalog_def is null then raise exception 'BiscuitFlow guest catalog function not found'; end if;
 def:=regexp_replace(catalog_def,'\mlimit[[:space:]]+100\M','','i');
 if def<>catalog_def then execute def; end if;
end
$migration$;
commit;
