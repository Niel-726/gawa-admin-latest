-- ============================================================================
-- Migration 001: Backfill Trust Ledger
-- One-time script: populates trust_ledger for all existing transactions that
-- don't already have an entry. Uses the same mapping logic as the
-- sync_trust_ledger() trigger function.
--
-- Safe to run with the auto-sync trigger already active, since the trigger
-- operates on the transactions table and uses `not exists` to avoid duplicating
-- entries that already have a transaction_id link.
-- ============================================================================
-- Usage: Execute in Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================================

do $$
declare
  txn record;
  v_trust_type text;
  v_trust_amount numeric(10,2);
  v_balance numeric(10,2);
  v_trust_status text;
  v_release_cond text;
  v_count integer := 0;
  v_skipped integer := 0;
begin
  raise notice 'Starting trust_ledger backfill...';

  -- Initialize running balance from any existing trust_ledger entries
  -- (e.g. from testing or manual admin creation)
  select coalesce(sum(amount), 0) into v_balance from public.trust_ledger;

  -- Process transactions in chronological order for correct running balance
  for txn in
    select *
    from public.transactions t
    where t.status not in ('cancelled', 'failed')
      and t.type in ('job_payment', 'rental_payment', 'deposit', 'galaw_purchase', 'payout', 'refund', 'fee')
      and not exists (
        select 1 from public.trust_ledger tl
        where tl.transaction_id = t.id
      )
    order by t.created_at asc, t.id asc
  loop
    -- Map transaction type → trust_ledger type and amount
    case
      when txn.type in ('job_payment', 'rental_payment') then
        v_trust_type := 'payment_in';
        v_trust_amount := abs(txn.amount);
      when txn.type in ('deposit', 'galaw_purchase') then
        v_trust_type := 'deposit';
        v_trust_amount := abs(txn.amount);
      when txn.type = 'payout' then
        v_trust_type := 'payout';
        v_trust_amount := -abs(txn.amount);
      when txn.type = 'refund' then
        v_trust_type := 'refund';
        v_trust_amount := -abs(txn.amount);
      when txn.type = 'fee' then
        v_trust_type := 'fee';
        v_trust_amount := -abs(txn.amount);
      else
        v_skipped := v_skipped + 1;
        continue;
    end case;

    -- Determine trust_ledger status from transaction status
    if txn.status in ('escrow', 'held') then
      v_trust_status := 'held';
    else
      v_trust_status := txn.status;
    end if;

    -- Determine release condition
    v_release_cond := null;
    if txn.type in ('job_payment') and txn.status in ('escrow', 'held') then
      v_release_cond := 'job_completion';
    elsif txn.type in ('rental_payment') and txn.status in ('escrow', 'held') then
      v_release_cond := 'rental_completion';
    end if;

    -- Compute running balance
    v_balance := v_balance + v_trust_amount;

    -- Insert trust_ledger entry
    insert into public.trust_ledger (
      transaction_id,
      user_id,
      type,
      amount,
      balance,
      status,
      release_date,
      release_condition,
      notes,
      created_at,
      updated_at
    ) values (
      txn.id,
      txn.user_id,
      v_trust_type,
      v_trust_amount,
      v_balance,
      v_trust_status,
      case when txn.status = 'completed' then txn.created_at else null end,
      v_release_cond,
      'Backfilled from migration 001',
      txn.created_at,
      now()
    );

    v_count := v_count + 1;

    -- Log progress every 100 entries
    if v_count % 100 = 0 then
      raise notice '  Processed % entries...', v_count;
    end if;
  end loop;

  raise notice 'Backfill complete: % entries created, % skipped (unknown types).', v_count, v_skipped;
end;
$$;
