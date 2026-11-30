-- ============================================================================
-- Synk RLS and Security Policy Test Suite
--
-- Can be executed via:
--   psql -f supabase/tests/rls.sql
-- or pasted directly into Supabase Dashboard -> SQL Editor.
--
-- This script runs inside a transaction and rolls back automatically, leaving
-- no test data behind.
-- ============================================================================

begin;

do $$
declare
  user_a uuid := '11111111-1111-1111-1111-111111111111';
  user_b uuid := '22222222-2222-2222-2222-222222222222';
  user_c uuid := '33333333-3333-3333-3333-333333333333';
  space_a_personal uuid;
  space_ab_shared uuid;
  comm_private uuid;
  comm_shared uuid;
  restock_shared uuid;
  restock_personal uuid;
  meal_shared uuid;
  wishlist_shared uuid;
  test_count int := 0;
  test_pass int := 0;
  err_caught boolean;
  rec record;
begin
  raise notice '------------------------------------------------------------';
  raise notice 'STARTING SYNK RLS & SECURITY TEST SUITE';
  raise notice '------------------------------------------------------------';

  -- 1. Setup Test Users
  delete from auth.users where id in (user_a, user_b, user_c);
  insert into auth.users (id, email, raw_user_meta_data) values
    (user_a, 'alice@example.com', '{"full_name": "Alice Developer", "username": "alice"}'::jsonb),
    (user_b, 'bob@example.com', '{"full_name": "Bob Partner", "username": "bob"}'::jsonb),
    (user_c, 'charlie@example.com', '{"full_name": "Charlie Attacker", "username": "charlie"}'::jsonb);

  -- 2. Setup Spaces as Alice (run as user_a)
  set local role authenticated;
  execute format('set local request.jwt.claim.sub = %L', user_a::text);

  space_a_personal := public.create_space('Alice Personal', 'personal');
  space_ab_shared := public.create_space('Alice & Bob', 'couple');

  -- Add Bob to shared space via invite/join
  perform public.invite_to_space(space_ab_shared, 'bob');

  -- Switch to Bob to accept invite
  execute format('set local request.jwt.claim.sub = %L', user_b::text);
  for rec in (select id from public.list_my_invitations()) loop
    perform public.respond_to_invitation(rec.id, true);
  end loop;

  -- --------------------------------------------------------------------------
  -- TEST 1: Direct space membership insertion is disallowed by RLS
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  execute format('set local request.jwt.claim.sub = %L', user_c::text);
  err_caught := false;
  begin
    -- Charlie attempts to insert directly into space_members for Alice's space
    insert into public.space_members (space_id, user_id, role)
    values (space_a_personal, user_c, 'member');
  exception when others then
    err_caught := true;
  end;

  if err_caught then
    test_pass := test_pass + 1;
    raise notice 'PASS [Test 1]: Direct space_members insertion rejected by RLS policy.';
  else
    raise exception 'FAIL [Test 1]: Charlie was able to directly join Alice''s personal space!';
  end if;

  -- --------------------------------------------------------------------------
  -- TEST 2: Private commitment isolation within shared space
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  -- Alice creates a private commitment in the shared space
  execute format('set local request.jwt.claim.sub = %L', user_a::text);
  insert into public.commitments (user_id, space_id, title, start_time, end_time, status, visibility)
  values (user_a, space_ab_shared, 'Doctor Appointment (Private)', now() + interval '1 day', now() + interval '1 day 1 hour', 'locked', 'private')
  returning id into comm_private;

  -- Alice creates a shared commitment
  insert into public.commitments (user_id, space_id, title, start_time, end_time, status, visibility)
  values (user_a, space_ab_shared, 'Dinner Date (Shared)', now() + interval '2 days', now() + interval '2 days 2 hours', 'locked', 'busy_only')
  returning id into comm_shared;

  -- Switch to Bob: Bob should see comm_shared, but NOT comm_private
  execute format('set local request.jwt.claim.sub = %L', user_b::text);
  select count(*) into rec from public.commitments where id = comm_private;

  if rec.count = 0 then
    test_pass := test_pass + 1;
    raise notice 'PASS [Test 2a]: Private commitment is invisible to partner in shared space.';
  else
    raise exception 'FAIL [Test 2a]: Bob was able to read Alice''s private commitment!';
  end if;

  select count(*) into rec from public.commitments where id = comm_shared;
  if rec.count = 1 then
    test_pass := test_pass + 1;
    raise notice 'PASS [Test 2b]: Non-private commitment in shared space is visible to partner.';
  else
    raise exception 'FAIL [Test 2b]: Bob cannot see shared commitment in their couple space!';
  end if;

  -- --------------------------------------------------------------------------
  -- TEST 3: Non-member space isolation
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  -- Switch to Charlie (outsider)
  execute format('set local request.jwt.claim.sub = %L', user_c::text);
  select count(*) into rec from public.commitments where space_id in (space_a_personal, space_ab_shared);

  if rec.count = 0 then
    test_pass := test_pass + 1;
    raise notice 'PASS [Test 3]: Outsider cannot view any commitments in foreign spaces.';
  else
    raise exception 'FAIL [Test 3]: Charlie was able to view commitments in spaces he does not belong to!';
  end if;

  -- --------------------------------------------------------------------------
  -- TEST 4: Commitment user_id immutability on update
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  -- Switch to Alice: try to update user_id to Bob
  execute format('set local request.jwt.claim.sub = %L', user_a::text);
  update public.commitments
     set user_id = user_b, title = 'Updated Title'
   where id = comm_shared;

  select user_id into rec from public.commitments where id = comm_shared;
  if rec.user_id = user_a then
    test_pass := test_pass + 1;
    raise notice 'PASS [Test 4]: Commitment user_id is immutable across updates (trigger preserved owner).';
  else
    raise exception 'FAIL [Test 4]: Commitment owner was reassigned from Alice to Bob!';
  end if;

  -- --------------------------------------------------------------------------
  -- TEST 5: Cannot leave personal space
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  execute format('set local request.jwt.claim.sub = %L', user_a::text);
  err_caught := false;
  begin
    perform public.leave_space(space_a_personal);
  exception when others then
    err_caught := true;
  end;

  if err_caught then
    test_pass := test_pass + 1;
    raise notice 'PASS [Test 5]: leave_space prevents leaving personal space.';
  else
    raise exception 'FAIL [Test 5]: Alice was able to leave her personal space!';
  end if;

  -- --------------------------------------------------------------------------
  -- TEST 6: Restock items isolation & couple sharing
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  execute format('set local request.jwt.claim.sub = %L', user_a::text);
  insert into public.restock_items (space_id, name, category, is_low, is_completed, added_by)
  values (space_ab_shared, 'Oat Milk', 'fridge', true, false, user_a)
  returning id into restock_shared;

  insert into public.restock_items (space_id, name, category, is_low, is_completed, added_by)
  values (space_a_personal, 'Secret Snack', 'snacks', true, false, user_a)
  returning id into restock_personal;

  -- Bob checks restock items: should see shared, but NOT personal
  execute format('set local request.jwt.claim.sub = %L', user_b::text);
  select count(*) into rec from public.restock_items where id = restock_shared;
  if rec.count <> 1 then
    raise exception 'FAIL [Test 6a]: Bob cannot see shared restock item in couple space!';
  end if;

  select count(*) into rec from public.restock_items where id = restock_personal;
  if rec.count <> 0 then
    raise exception 'FAIL [Test 6b]: Bob can see Alice''s personal restock item!';
  end if;

  -- Charlie checks restock items: should see 0
  execute format('set local request.jwt.claim.sub = %L', user_c::text);
  select count(*) into rec from public.restock_items where id in (restock_shared, restock_personal);
  if rec.count <> 0 then
    raise exception 'FAIL [Test 6c]: Charlie can see restock items in foreign spaces!';
  end if;
  test_pass := test_pass + 1;
  raise notice 'PASS [Test 6]: Restock items are scoped to spaces and isolated from outsiders.';

  -- --------------------------------------------------------------------------
  -- TEST 7: Meal plans isolation & couple sharing
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  execute format('set local request.jwt.claim.sub = %L', user_a::text);
  insert into public.meal_plans (space_id, plan_date, meal_type, title)
  values (space_ab_shared, current_date, 'dinner', 'Homemade Pasta')
  returning id into meal_shared;

  -- Bob checks meal plans
  execute format('set local request.jwt.claim.sub = %L', user_b::text);
  select count(*) into rec from public.meal_plans where id = meal_shared;
  if rec.count <> 1 then
    raise exception 'FAIL [Test 7a]: Bob cannot see shared meal plan in couple space!';
  end if;

  -- Charlie checks meal plans
  execute format('set local request.jwt.claim.sub = %L', user_c::text);
  select count(*) into rec from public.meal_plans where id = meal_shared;
  if rec.count <> 0 then
    raise exception 'FAIL [Test 7b]: Charlie can see meal plan in couple space!';
  end if;
  test_pass := test_pass + 1;
  raise notice 'PASS [Test 7]: Meal plans are visible to space members and isolated from outsiders.';

  -- --------------------------------------------------------------------------
  -- TEST 8: Wishlist items isolation & couple sharing
  -- --------------------------------------------------------------------------
  test_count := test_count + 1;
  execute format('set local request.jwt.claim.sub = %L', user_a::text);
  insert into public.wishlist_items (space_id, user_id, title, target_amount, current_amount, frequency)
  values (space_ab_shared, user_a, 'Trip to Japan', 3000, 500, 'monthly')
  returning id into wishlist_shared;

  -- Bob checks wishlist
  execute format('set local request.jwt.claim.sub = %L', user_b::text);
  select count(*) into rec from public.wishlist_items where id = wishlist_shared;
  if rec.count <> 1 then
    raise exception 'FAIL [Test 8a]: Bob cannot see shared wishlist goal in couple space!';
  end if;

  -- Charlie checks wishlist
  execute format('set local request.jwt.claim.sub = %L', user_c::text);
  select count(*) into rec from public.wishlist_items where id = wishlist_shared;
  if rec.count <> 0 then
    raise exception 'FAIL [Test 8b]: Charlie can see wishlist item in couple space!';
  end if;
  test_pass := test_pass + 1;
  raise notice 'PASS [Test 8]: Wishlist items are visible to space members and isolated from outsiders.';

  raise notice '------------------------------------------------------------';
  raise notice 'ALL % OF % TESTS PASSED SUCCESSFULLY', test_pass, test_count;
  raise notice '------------------------------------------------------------';
end $$;

rollback;
