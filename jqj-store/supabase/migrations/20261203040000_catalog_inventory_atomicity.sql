-- Catalog writes and checkout reservations share one lock order:
-- products ordered by id, then variants ordered by id.
-- Reservation and its order lines commit together.
-- Restoring stock does not clear a manual unavailable or draft tag.

begin;

-- Older admin saves stored a manual out-of-stock choice only as in_stock = false.
-- Tag those rows before the new restore functions treat quantity as availability.
update public.products
set tags = coalesce(tags, array[]::text[]) || array['unavailable']
where in_stock is not true
  and coalesce(stock_count, 0) > 0
  and not exists (
    select 1
    from unnest(coalesce(tags, array[]::text[])) as tag
    where lower(btrim(tag)) in ('unavailable', 'draft')
  );

create or replace function public.catalog_quantity_is_sellable(
  p_stock integer,
  p_tags text[]
)
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(p_stock, 0) > 0
    and not exists (
      select 1
      from unnest(coalesce(p_tags, array[]::text[])) as tag
      where lower(btrim(tag)) in ('unavailable', 'draft')
    );
$$;

create or replace function public.reserve_inventory(order_items jsonb)
returns table(success boolean, message text)
language plpgsql
set search_path = public
as $$
declare
  row_data record;
  current_stock integer;
  variant_total integer;
  product_tags text[];
  product_available boolean;
begin
  perform 1
  from products
  where id in (
    select distinct (entry ->> 'product_id')::uuid
    from jsonb_array_elements(coalesce(order_items, '[]'::jsonb)) as entry
    where nullif(entry ->> 'product_id', '') is not null
  )
  order by id
  for update;

  perform 1
  from product_variants
  where id in (
    select distinct nullif(entry ->> 'variant_id', '')::uuid
    from jsonb_array_elements(coalesce(order_items, '[]'::jsonb)) as entry
    where nullif(entry ->> 'variant_id', '') is not null
  )
  order by id
  for update;

  for row_data in
    select
      (entry ->> 'product_id')::uuid as product_id,
      nullif(entry ->> 'variant_id', '')::uuid as variant_id,
      greatest(0, (entry ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(coalesce(order_items, '[]'::jsonb)) as entry
  loop
    if row_data.quantity <= 0 then
      continue;
    end if;

    select tags, in_stock
    into product_tags, product_available
    from products
    where id = row_data.product_id;

    if product_available is not true
      or exists (
        select 1
        from unnest(coalesce(product_tags, array[]::text[])) as tag
        where lower(btrim(tag)) in ('unavailable', 'draft')
      ) then
      raise exception 'Product stock unavailable';
    end if;

    if row_data.variant_id is not null then
      select stock_count into current_stock
      from product_variants
      where id = row_data.variant_id;

      if current_stock is null or current_stock < row_data.quantity then
        raise exception 'Variant stock unavailable';
      end if;

      update product_variants
      set stock_count = stock_count - row_data.quantity
      where id = row_data.variant_id;

      select coalesce(sum(stock_count), 0) into variant_total
      from product_variants
      where product_id = row_data.product_id;

      update products
      set
        stock_count = variant_total,
        in_stock = public.catalog_quantity_is_sellable(variant_total, tags)
      where id = row_data.product_id;
    else
      select stock_count into current_stock
      from products
      where id = row_data.product_id;

      if current_stock is null or current_stock < row_data.quantity then
        raise exception 'Product stock unavailable';
      end if;

      update products
      set
        stock_count = stock_count - row_data.quantity,
        in_stock = public.catalog_quantity_is_sellable(
          stock_count - row_data.quantity,
          tags
        )
      where id = row_data.product_id;
    end if;
  end loop;

  return query select true, 'Stock reserved';
end;
$$;

create or replace function public.restore_inventory(order_items jsonb)
returns table(success boolean, message text)
language plpgsql
set search_path = public
as $$
declare
  row_data record;
  variant_total integer;
begin
  perform 1
  from products
  where id in (
    select distinct (entry ->> 'product_id')::uuid
    from jsonb_array_elements(coalesce(order_items, '[]'::jsonb)) as entry
    where nullif(entry ->> 'product_id', '') is not null
  )
  order by id
  for update;

  perform 1
  from product_variants
  where id in (
    select distinct nullif(entry ->> 'variant_id', '')::uuid
    from jsonb_array_elements(coalesce(order_items, '[]'::jsonb)) as entry
    where nullif(entry ->> 'variant_id', '') is not null
  )
  order by id
  for update;

  for row_data in
    select
      (entry ->> 'product_id')::uuid as product_id,
      nullif(entry ->> 'variant_id', '')::uuid as variant_id,
      greatest(0, (entry ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(coalesce(order_items, '[]'::jsonb)) as entry
  loop
    if row_data.quantity <= 0 then
      continue;
    end if;

    if row_data.variant_id is not null then
      update product_variants
      set stock_count = stock_count + row_data.quantity
      where id = row_data.variant_id;

      if not found then
        raise exception 'Variant not found while restoring inventory';
      end if;

      select coalesce(sum(stock_count), 0) into variant_total
      from product_variants
      where product_id = row_data.product_id;

      update products
      set
        stock_count = variant_total,
        in_stock = public.catalog_quantity_is_sellable(variant_total, tags)
      where id = row_data.product_id;
    else
      update products
      set
        stock_count = stock_count + row_data.quantity,
        in_stock = public.catalog_quantity_is_sellable(
          stock_count + row_data.quantity,
          tags
        )
      where id = row_data.product_id;

      if not found then
        raise exception 'Product not found while restoring inventory';
      end if;
    end if;
  end loop;

  return query select true, 'Stock restored';
end;
$$;

drop function if exists public.reserve_order_inventory(uuid, jsonb);

create function public.reserve_order_inventory(
  p_order_id uuid,
  order_items jsonb,
  p_lines jsonb default null
)
returns table(success boolean, already_reserved boolean, message text)
language plpgsql
set search_path = public
as $$
declare
  is_reserved boolean;
  line_count integer;
begin
  select inventory_reserved into is_reserved
  from orders
  where id = p_order_id
  for update;

  if is_reserved is null then
    raise exception 'Order not found while reserving inventory';
  end if;

  if is_reserved then
    select count(*) into line_count
    from order_items
    where order_id = p_order_id;

    if coalesce(line_count, 0) = 0 and p_lines is not null then
      perform public.insert_reserved_order_lines(p_order_id, p_lines);
    end if;

    return query select true, true, 'Inventory already reserved';
    return;
  end if;

  perform reserve_inventory(order_items);

  if p_lines is not null then
    perform public.insert_reserved_order_lines(p_order_id, p_lines);
  end if;

  update orders
  set inventory_reserved = true
  where id = p_order_id;

  return query select true, false, 'Inventory reserved';
end;
$$;

create or replace function public.insert_reserved_order_lines(
  p_order_id uuid,
  p_lines jsonb
)
returns void
language plpgsql
set search_path = public
as $$
begin
  insert into order_items (
    order_id,
    product_id,
    variant_id,
    product_name,
    sku,
    variant_size,
    variant_material,
    quantity,
    price_at_purchase,
    line_item_meta
  )
  select
    p_order_id,
    (entry ->> 'product_id')::uuid,
    nullif(entry ->> 'variant_id', '')::uuid,
    entry ->> 'product_name',
    nullif(entry ->> 'sku', ''),
    nullif(entry ->> 'variant_size', ''),
    nullif(entry ->> 'variant_material', ''),
    greatest(0, (entry ->> 'quantity')::integer),
    (entry ->> 'price_at_purchase')::decimal(10, 2),
    coalesce(entry -> 'line_item_meta', '{}'::jsonb)
  from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) as entry;
end;
$$;

create or replace function public.save_catalog_product(
  p_product_id uuid,
  p_patch jsonb,
  p_variants jsonb
)
returns void
language plpgsql
set search_path = public
as $$
declare
  existing_ids uuid[];
  variant record;
  removed_id uuid;
  next_tags text[];
  current_stock integer;
  next_stock integer;
  variant_count integer;
  variant_total integer;
begin
  if p_patch is null then
    p_patch := '{}'::jsonb;
  end if;

  perform 1 from products where id = p_product_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  perform 1
  from product_variants
  where product_id = p_product_id
  order by id
  for update;

  update products
  set
    name = case when p_patch ? 'name' then p_patch ->> 'name' else name end,
    slug = case when p_patch ? 'slug' then p_patch ->> 'slug' else slug end,
    description = case
      when p_patch ? 'description' then p_patch ->> 'description'
      else description
    end,
    sku = case
      when p_patch ? 'sku' then nullif(btrim(p_patch ->> 'sku'), '')
      else sku
    end,
    price = case
      when p_patch ? 'price' then (p_patch ->> 'price')::decimal(10, 2)
      else price
    end,
    category_id = case
      when p_patch ? 'category_id' then nullif(p_patch ->> 'category_id', '')::uuid
      else category_id
    end,
    images = case
      when p_patch ? 'images' then (
        select coalesce(array_agg(value), array[]::text[])
        from jsonb_array_elements_text(coalesce(p_patch -> 'images', '[]'::jsonb)) as value
      )
      else images
    end,
    tags = case
      when p_patch ? 'tags' then (
        select coalesce(array_agg(value), array[]::text[])
        from jsonb_array_elements_text(coalesce(p_patch -> 'tags', '[]'::jsonb)) as value
      )
      else tags
    end,
    low_stock_threshold = case
      when p_patch ? 'low_stock_threshold' then (p_patch ->> 'low_stock_threshold')::integer
      else low_stock_threshold
    end
  where id = p_product_id;

  if p_variants is not null then
    select coalesce(array_agg(id), array[]::uuid[])
    into existing_ids
    from product_variants
    where product_id = p_product_id;

    for removed_id in
      select id
      from product_variants
      where product_id = p_product_id
        and not (
          id in (
            select (entry ->> 'id')::uuid
            from jsonb_array_elements(p_variants) as entry
            where nullif(entry ->> 'id', '') is not null
          )
        )
    loop
      if exists (
        select 1
        from order_items oi
        join orders o on o.id = oi.order_id
        where oi.variant_id = removed_id
          and o.inventory_reserved is true
          and lower(coalesce(o.status, '')) in (
            'pending', 'processing', 'paid', 'packed', 'failed',
            'failed_fulfillment', 'inventory_exception'
          )
      ) then
        raise exception 'A variant held by an open order cannot be removed.';
      end if;
    end loop;

    update product_variants
    set sku = 'tmp-' || id::text
    where product_id = p_product_id
      and id in (
        select (entry ->> 'id')::uuid
        from jsonb_array_elements(p_variants) as entry
        where nullif(entry ->> 'id', '') is not null
      );

    delete from product_variants
    where product_id = p_product_id
      and not (
        id in (
          select (entry ->> 'id')::uuid
          from jsonb_array_elements(p_variants) as entry
          where nullif(entry ->> 'id', '') is not null
        )
      );

    for variant in
      select entry
      from jsonb_array_elements(p_variants) as entry
    loop
      if nullif(variant.entry ->> 'id', '') is not null
        and (variant.entry ->> 'id')::uuid = any(existing_ids) then
        if variant.entry ? 'stock_count'
          and variant.entry ? 'expected_stock_count'
          and exists (
            select 1
            from product_variants
            where id = (variant.entry ->> 'id')::uuid
              and stock_count is distinct from (variant.entry ->> 'expected_stock_count')::integer
          ) then
          raise exception 'Stock changed while this product was open.';
        end if;

        update product_variants
        set
          size = nullif(variant.entry ->> 'size', ''),
          material = nullif(variant.entry ->> 'material', ''),
          sku = variant.entry ->> 'sku',
          stock_count = case
            when variant.entry ? 'stock_count' then greatest(
              0,
              coalesce((variant.entry ->> 'stock_count')::integer, 0)
            )
            else stock_count
          end
        where id = (variant.entry ->> 'id')::uuid;
      else
        insert into product_variants (
          product_id,
          size,
          material,
          sku,
          stock_count
        )
        values (
          p_product_id,
          nullif(variant.entry ->> 'size', ''),
          nullif(variant.entry ->> 'material', ''),
          variant.entry ->> 'sku',
          greatest(0, coalesce((variant.entry ->> 'stock_count')::integer, 0))
        );
      end if;
    end loop;
  end if;

  if p_patch ? 'legacy_in_stock' then
    if (p_patch ->> 'legacy_in_stock')::boolean then
      update products
      set tags = coalesce(
        (
          select array_agg(tag)
          from unnest(coalesce(tags, array[]::text[])) as tag
          where lower(btrim(tag)) <> 'unavailable'
        ),
        array[]::text[]
      )
      where id = p_product_id;
    else
      update products
      set tags = coalesce(
        (
          select array_agg(tag)
          from unnest(coalesce(tags, array[]::text[])) as tag
          where lower(btrim(tag)) <> 'unavailable'
        ),
        array[]::text[]
      ) || array['unavailable']
      where id = p_product_id;
    end if;
  end if;

  if p_patch ? 'catalog_status' then
    update products
    set tags = coalesce(
      (
        select array_agg(tag)
        from unnest(coalesce(tags, array[]::text[])) as tag
        where lower(btrim(tag)) not in ('draft', 'unavailable')
      ),
      array[]::text[]
    ) || case p_patch ->> 'catalog_status'
      when 'draft' then array['draft']
      when 'out_of_stock' then array['unavailable']
      else array[]::text[]
    end
    where id = p_product_id;
  end if;

  select tags, stock_count
  into next_tags, current_stock
  from products
  where id = p_product_id;

  select count(*), coalesce(sum(stock_count), 0)
  into variant_count, variant_total
  from product_variants
  where product_id = p_product_id;

  if variant_count > 0
    and (
      p_variants is not null
      or coalesce(p_patch ->> 'reconcile_variant_stock', '') = 'true'
    ) then
    next_stock := variant_total;
  elsif p_patch ? 'stock_count' and coalesce(variant_count, 0) = 0 then
    if p_patch ? 'expected_stock_count'
      and current_stock is distinct from (p_patch ->> 'expected_stock_count')::integer then
      raise exception 'Stock changed while this product was open.';
    end if;
    next_stock := greatest(0, (p_patch ->> 'stock_count')::integer);
  else
    next_stock := current_stock;
  end if;

  update products
  set
    stock_count = next_stock,
    in_stock = case
      when exists (
        select 1
        from unnest(coalesce(next_tags, array[]::text[])) as tag
        where lower(btrim(tag)) = 'unavailable'
      ) then false
      when p_patch ? 'legacy_in_stock'
        and (p_patch ->> 'legacy_in_stock')::boolean is false then false
      when p_patch ? 'legacy_in_stock' then next_stock > 0
      when p_patch ? 'in_stock' and (p_patch ->> 'in_stock')::boolean is false then false
      when p_patch ? 'in_stock' then next_stock > 0
      when p_variants is not null
        or coalesce(p_patch ->> 'reconcile_variant_stock', '') = 'true'
        or (p_patch ? 'stock_count' and coalesce(variant_count, 0) = 0)
        then next_stock > 0
      else in_stock
    end
  where id = p_product_id;
end;
$$;

create or replace function public.create_catalog_product(
  p_product jsonb,
  p_variants jsonb
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  new_id uuid;
  variant record;
  variant_total integer;
  created_tags text[];
begin
  insert into products (
    name,
    slug,
    description,
    sku,
    price,
    category_id,
    images,
    tags,
    stock_count,
    low_stock_threshold,
    in_stock
  )
  values (
    p_product ->> 'name',
    p_product ->> 'slug',
    p_product ->> 'description',
    nullif(btrim(coalesce(p_product ->> 'sku', '')), ''),
    (p_product ->> 'price')::decimal(10, 2),
    nullif(p_product ->> 'category_id', '')::uuid,
    (
      select coalesce(array_agg(value), array[]::text[])
      from jsonb_array_elements_text(coalesce(p_product -> 'images', '[]'::jsonb)) as value
    ),
    (
      select coalesce(array_agg(value), array[]::text[])
      from jsonb_array_elements_text(coalesce(p_product -> 'tags', '[]'::jsonb)) as value
    ),
    greatest(0, coalesce((p_product ->> 'stock_count')::integer, 0)),
    greatest(0, coalesce((p_product ->> 'low_stock_threshold')::integer, 5)),
    coalesce((p_product ->> 'in_stock')::boolean, true)
  )
  returning id into new_id;

  for variant in
    select entry
    from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb)) as entry
  loop
    insert into product_variants (
      product_id,
      size,
      material,
      sku,
      stock_count
    )
    values (
      new_id,
      nullif(variant.entry ->> 'size', ''),
      nullif(variant.entry ->> 'material', ''),
      variant.entry ->> 'sku',
      greatest(0, coalesce((variant.entry ->> 'stock_count')::integer, 0))
    );
  end loop;

  select coalesce(sum(stock_count), 0)
  into variant_total
  from product_variants
  where product_id = new_id;

  if exists (select 1 from product_variants where product_id = new_id) then
    select tags into created_tags from products where id = new_id;
    update products
    set
      stock_count = variant_total,
      in_stock = variant_total > 0
        and not exists (
          select 1
          from unnest(coalesce(created_tags, array[]::text[])) as tag
          where lower(btrim(tag)) = 'unavailable'
        )
    where id = new_id;
  end if;

  return new_id;
end;
$$;

create or replace function public.delete_catalog_product(p_product_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform 1 from products where id = p_product_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  perform 1
  from product_variants
  where product_id = p_product_id
  order by id
  for update;

  if exists (
    select 1
    from order_items oi
    join orders o on o.id = oi.order_id
    where o.inventory_reserved is true
      and lower(coalesce(o.status, '')) in (
        'pending', 'processing', 'paid', 'packed', 'failed',
        'failed_fulfillment', 'inventory_exception'
      )
      and (
        oi.product_id = p_product_id
        or oi.variant_id in (
          select id from product_variants where product_id = p_product_id
        )
      )
  ) then
    raise exception 'This product is held by an open order and cannot be deleted.';
  end if;

  delete from products where id = p_product_id;
end;
$$;

revoke execute on function public.catalog_quantity_is_sellable(integer, text[]) from public, anon, authenticated;
revoke execute on function public.reserve_inventory(jsonb) from public, anon, authenticated;
revoke execute on function public.restore_inventory(jsonb) from public, anon, authenticated;
revoke execute on function public.reserve_order_inventory(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.insert_reserved_order_lines(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.save_catalog_product(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.create_catalog_product(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.delete_catalog_product(uuid) from public, anon, authenticated;

grant execute on function public.catalog_quantity_is_sellable(integer, text[]) to service_role;
grant execute on function public.reserve_inventory(jsonb) to service_role;
grant execute on function public.restore_inventory(jsonb) to service_role;
grant execute on function public.reserve_order_inventory(uuid, jsonb, jsonb) to service_role;
grant execute on function public.insert_reserved_order_lines(uuid, jsonb) to service_role;
grant execute on function public.save_catalog_product(uuid, jsonb, jsonb) to service_role;
grant execute on function public.create_catalog_product(jsonb, jsonb) to service_role;
grant execute on function public.delete_catalog_product(uuid) to service_role;

commit;
