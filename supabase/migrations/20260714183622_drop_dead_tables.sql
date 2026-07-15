-- ============================================================================
-- Migration 010: Drop Dead Tables & Orphan FK Columns
-- Safely removes 8 unused tables and 4 orphan FK columns from active tables.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Phase 1: Drop FK constraints on active tables pointing to dead tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.proposals         DROP CONSTRAINT IF EXISTS proposals_job_completion_id_fkey;
ALTER TABLE public.job_tasks         DROP CONSTRAINT IF EXISTS job_tasks_milestone_id_fkey;
ALTER TABLE public.trust_ledger      DROP CONSTRAINT IF EXISTS trust_ledger_rental_payment_id_fkey;
ALTER TABLE public.trust_ledger      DROP CONSTRAINT IF EXISTS trust_ledger_security_deposit_id_fkey;

-- ---------------------------------------------------------------------------
-- Phase 2: Drop orphan FK columns from active tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.proposals         DROP COLUMN IF EXISTS job_completion_id;
ALTER TABLE public.job_tasks         DROP COLUMN IF EXISTS milestone_id;
ALTER TABLE public.trust_ledger      DROP COLUMN IF EXISTS rental_payment_id;
ALTER TABLE public.trust_ledger      DROP COLUMN IF EXISTS security_deposit_id;

-- ---------------------------------------------------------------------------
-- Phase 3: Drop indexes on dead tables
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS idx_job_matches_job;
DROP INDEX IF EXISTS idx_job_matches_proposal;
DROP INDEX IF EXISTS idx_job_matches_client;
DROP INDEX IF EXISTS idx_job_matches_worker;
DROP INDEX IF EXISTS idx_job_matches_status;
DROP INDEX IF EXISTS idx_check_ins_match;
DROP INDEX IF EXISTS idx_check_ins_client;
DROP INDEX IF EXISTS idx_check_ins_worker;
DROP INDEX IF EXISTS idx_job_completion_match;
DROP INDEX IF EXISTS idx_job_completion_admin;
DROP INDEX IF EXISTS idx_job_payments_match;
DROP INDEX IF EXISTS idx_job_payments_client;
DROP INDEX IF EXISTS idx_job_payments_worker;
DROP INDEX IF EXISTS idx_job_payments_status;
DROP INDEX IF EXISTS idx_rental_requests_listing;
DROP INDEX IF EXISTS idx_rental_requests_owner;
DROP INDEX IF EXISTS idx_rental_requests_renter;
DROP INDEX IF EXISTS idx_rental_requests_status;
DROP INDEX IF EXISTS idx_rental_payments_rental;
DROP INDEX IF EXISTS idx_rental_payments_client;
DROP INDEX IF EXISTS idx_rental_payments_owner;
DROP INDEX IF EXISTS idx_rental_payments_status;
DROP INDEX IF EXISTS idx_security_deposits_request;
DROP INDEX IF EXISTS idx_security_deposits_payer;
DROP INDEX IF EXISTS idx_security_deposits_status;
DROP INDEX IF EXISTS idx_proposals_job_completion;
DROP INDEX IF EXISTS idx_job_tasks_milestone;

-- ---------------------------------------------------------------------------
-- Phase 4: Drop RLS policies on dead tables
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Staff can read job_matches"       ON public.job_matches;
DROP POLICY IF EXISTS "Staff can update job_matches"     ON public.job_matches;
DROP POLICY IF EXISTS "Staff can insert job_matches"     ON public.job_matches;
DROP POLICY IF EXISTS "Staff can read check_ins"         ON public.check_ins;
DROP POLICY IF EXISTS "Staff can manage check_ins"       ON public.check_ins;
DROP POLICY IF EXISTS "Staff can read job_completion"    ON public.job_completion;
DROP POLICY IF EXISTS "Staff can manage job_completion"  ON public.job_completion;
DROP POLICY IF EXISTS "Staff can read job_payments"      ON public.job_payments;
DROP POLICY IF EXISTS "Staff can manage job_payments"    ON public.job_payments;
DROP POLICY IF EXISTS "Staff can read rental_requests"        ON public.rental_requests;
DROP POLICY IF EXISTS "Staff can manage rental_requests"      ON public.rental_requests;
DROP POLICY IF EXISTS "Staff can read rental_payments"        ON public.rental_payments;
DROP POLICY IF EXISTS "Staff can manage rental_payments"      ON public.rental_payments;
DROP POLICY IF EXISTS "Staff can read security_deposits"      ON public.security_deposits;
DROP POLICY IF EXISTS "Staff can manage security_deposits"    ON public.security_deposits;
DROP POLICY IF EXISTS "Staff can read milestones"             ON public.milestones;
DROP POLICY IF EXISTS "Staff can manage milestones"           ON public.milestones;

-- ---------------------------------------------------------------------------
-- Phase 5: Drop dependent tables first, then parent dead tables
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS public.check_ins CASCADE;
DROP TABLE IF EXISTS public.job_completion CASCADE;
DROP TABLE IF EXISTS public.job_payments CASCADE;
DROP TABLE IF EXISTS public.milestones CASCADE;
DROP TABLE IF EXISTS public.rental_payments CASCADE;
DROP TABLE IF EXISTS public.security_deposits CASCADE;
DROP TABLE IF EXISTS public.rental_requests CASCADE;
DROP TABLE IF EXISTS public.job_matches CASCADE;
