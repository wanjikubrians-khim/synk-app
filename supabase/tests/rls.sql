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

  raise notice '------------------------------------------------------------';
  raise notice 'ALL % OF % TESTS PASSED SUCCESSFULLY', test_pass, test_count;
  raise notice '------------------------------------------------------------';
end $$;

rollback;
