const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');
const { createAuditLog } = require('../middleware/auditLogger');

const REVIEW_DAYS = 3;

async function getProposalWithJob(proposalId) {
  const { data: proposal, error } = await supabase
    .from('proposals')
    .select('*')
    .eq('id', proposalId)
    .single();
  if (error || !proposal) return null;

  const { data: job } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', proposal.job_id)
    .single();

  return { ...proposal, jobs: job };
}

async function releasePayment(job, proposal, adminUser) {
  const { data: transaction, error: txnErr } = await supabase
    .from('transactions')
    .insert({
      type: 'job_payment',
      amount: proposal.amount || job.budget || 0,
      status: 'completed',
      payment_method: 'wallet',
      user_id: proposal.talent_id,
      related_id: job.id,
      related_type: 'job',
      description: `Payment released for job "${job.title}" — job completed`,
      net_amount: proposal.amount || job.budget || 0,
    })
    .select()
    .single();

  if (txnErr) throw new Error('Failed to process payment: ' + txnErr.message);
  return transaction;
}

async function completeJob(job, proposal) {
  await supabase
    .from('jobs')
    .update({ status: 'finished', updated_at: new Date().toISOString() })
    .eq('id', job.id);

  await supabase
    .from('proposals')
    .update({ completion_status: 'verified' })
    .eq('id', proposal.id);
}

async function markDone(req, res) {
  const proposal = await getProposalWithJob(req.params.id);
  if (!proposal) return res.status(404).json({ error: 'Proposal not found' });
  if (proposal.status !== 'accepted') return res.status(400).json({ error: 'Proposal is not accepted' });
  if (proposal.completion_status === 'completed') return res.status(400).json({ error: 'Already marked as done' });

  const deadline = new Date(Date.now() + REVIEW_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase
    .from('proposals')
    .update({
      completion_status: 'completed',
      completed_at: new Date().toISOString(),
      review_deadline: deadline,
    })
    .eq('id', req.params.id);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Job marked as done. Client has 3 days to respond.', data: { reviewDeadline: deadline } });
}

async function confirmCompletion(req, res) {
  const proposal = await getProposalWithJob(req.params.id);
  if (!proposal) return res.status(404).json({ error: 'Proposal not found' });
  if (proposal.completion_status !== 'completed') return res.status(400).json({ error: 'Job has not been marked as done yet' });
  if (proposal.client_response) return res.status(400).json({ error: 'Already responded to this completion' });

  const job = proposal.jobs;

  await supabase
    .from('proposals')
    .update({
      client_response: 'confirmed',
      client_responded_at: new Date().toISOString(),
    })
    .eq('id', req.params.id);

  try {
    await releasePayment(job, proposal, req.user);
    await completeJob(job, proposal);
  } catch (err) {
    return res.status(500).json({ error: 'Payment processing failed: ' + err.message });
  }

  await createAuditLog({
    agentId: req.user.id,
    agentName: req.user.name,
    action: 'confirm_completion',
    module: 'completions',
    targetId: job.id,
    targetType: 'job',
    description: `Client confirmed completion for job "${job.title}". Payment released.`,
    ipAddress: req.ip,
    userAgent: req.headers?.['user-agent'],
  });

  res.json({ message: 'Completion confirmed. Payment released.' });
}

async function disputeCompletion(req, res) {
  const proposal = await getProposalWithJob(req.params.id);
  if (!proposal) return res.status(404).json({ error: 'Proposal not found' });
  if (proposal.completion_status !== 'completed') return res.status(400).json({ error: 'Job has not been marked as done yet' });
  if (proposal.client_response) return res.status(400).json({ error: 'Already responded to this completion' });

  const job = proposal.jobs;

  await supabase
    .from('proposals')
    .update({
      client_response: 'disputed',
      client_responded_at: new Date().toISOString(),
      completion_status: 'disputed',
    })
    .eq('id', req.params.id);

  await supabase
    .from('jobs')
    .update({ status: 'disputed', updated_at: new Date().toISOString() })
    .eq('id', job.id);

  await createAuditLog({
    agentId: req.user.id,
    agentName: req.user.name,
    action: 'dispute_completion',
    module: 'completions',
    targetId: job.id,
    targetType: 'job',
    description: `Client disputed completion for job "${job.title}". Awaiting admin review.`,
    ipAddress: req.ip,
    userAgent: req.headers?.['user-agent'],
  });

  res.json({ message: 'Completion disputed. Admin will review.' });
}

async function listDisputed(req, res) {
  const { page = 1, limit = 20 } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  const { data: jobs, error, count } = await supabase
    .from('jobs')
    .select('*', { count: 'exact' })
    .eq('status', 'disputed')
    .order('updated_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });

  if (!jobs || jobs.length === 0) {
    return res.json({ data: [], pagination: { total: 0, page: +page, limit: +limit, totalPages: 0 } });
  }

  const jobIds = jobs.map((j) => j.id);
  const clientIds = [...new Set(jobs.map((j) => j.client_id))];

  const { data: proposals } = await supabase
    .from('proposals')
    .select('*')
    .in('job_id', jobIds)
    .eq('status', 'accepted');

  const talentIds = [...new Set((proposals || []).map((p) => p.talent_id))];
  const allProfileIds = [...new Set([...clientIds, ...talentIds])];

  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, name, email, phone, location, rating, role')
    .in('id', allProfileIds);

  const profileMap = {};
  (profiles || []).forEach((p) => { profileMap[p.id] = p; });

  const proposalByJob = {};
  (proposals || []).forEach((p) => {
    if (!proposalByJob[p.job_id]) proposalByJob[p.job_id] = [];
    proposalByJob[p.job_id].push({ ...toCamelCase(p), talentInfo: profileMap[p.talent_id] || { name: p.talent_id } });
  });

  const enriched = jobs.map((job) => {
    const jobProposals = proposalByJob[job.id] || [];
    const accepted = jobProposals[0] || null;

    let proofFiles = [];
    if (accepted?.proofOfCompletion) {
      try {
        const parsed = JSON.parse(accepted.proofOfCompletion);
        proofFiles = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        proofFiles = [{ type: 'document', url: accepted.proofOfCompletion, label: 'Proof of Completion' }];
      }
    }

    const clientInfo = profileMap[job.client_id] || { name: job.client_id };

    return {
      ...toCamelCase(job),
      clientInfo,
      talent: accepted ? { ...accepted, talentInfo: profileMap[accepted.talentId] || { name: accepted.talentId }, proofFiles } : null,
    };
  });

  res.json({
    data: enriched,
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

async function resolveDispute(req, res) {
  const { id } = req.params;
  const { action, adminNote } = req.body;

  if (!action || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Action must be "approve" or "reject"' });
  }
  if (!adminNote || !adminNote.trim()) {
    return res.status(400).json({ error: 'Admin note is required' });
  }

  const { data: job, error: jobErr } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', id)
    .eq('status', 'disputed')
    .single();

  if (jobErr || !job) return res.status(404).json({ error: 'Disputed job not found' });

  const { data: proposal } = await supabase
    .from('proposals')
    .select('*')
    .eq('job_id', id)
    .eq('status', 'accepted')
    .maybeSingle();

  if (action === 'approve') {
    try {
      await releasePayment(job, proposal, req.user);
      await completeJob(job, proposal);
    } catch (err) {
      return res.status(500).json({ error: 'Payment processing failed: ' + err.message });
    }

    await createAuditLog({
      agentId: req.user.id,
      agentName: req.user.name,
      action: 'resolve_dispute_approve',
      module: 'completions',
      targetId: id,
      targetType: 'job',
      description: `Admin approved disputed completion for job "${job.title}". Payment released. Note: ${adminNote.trim()}`,
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });

    res.json({ message: `Dispute resolved — payment approved for job "${job.title}".` });
  } else {
    await supabase
      .from('jobs')
      .update({ status: 'flagged', flags: (job.flags || 0) + 1, updated_at: new Date().toISOString() })
      .eq('id', id);

    await createAuditLog({
      agentId: req.user.id,
      agentName: req.user.name,
      action: 'resolve_dispute_reject',
      module: 'completions',
      targetId: id,
      targetType: 'job',
      description: `Admin rejected disputed completion for job "${job.title}". Flagged for investigation. Note: ${adminNote.trim()}`,
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });

    res.json({ message: `Dispute rejected — job "${job.title}" flagged for investigation.` });
  }
}

async function processExpiredReviews(req, res) {
  const now = new Date().toISOString();

  const { data: expired } = await supabase
    .from('proposals')
    .select('*, jobs(*)')
    .eq('completion_status', 'completed')
    .is('client_response', null)
    .lt('review_deadline', now);

  if (!expired || expired.length === 0) {
    return res.json({ message: 'No expired reviews found', processed: 0 });
  }

  let processed = 0;
  for (const proposal of expired) {
    try {
      const job = proposal.jobs;
      await releasePayment(job, proposal, req.user);
      await completeJob(job, proposal);

      await supabase
        .from('proposals')
        .update({ client_response: 'confirmed', client_responded_at: now })
        .eq('id', proposal.id);

      await createAuditLog({
        agentId: req.user?.id || '00000000-0000-0000-0000-000000000000',
        agentName: req.user?.name || 'System',
        action: 'auto_complete',
        module: 'completions',
        targetId: job.id,
        targetType: 'job',
        description: `Auto-completed — client did not respond within ${REVIEW_DAYS}-day review window for job "${job.title}". Payment released.`,
        ipAddress: req.ip,
        userAgent: req.headers?.['user-agent'],
      });
      processed++;
    } catch (err) {
      console.error(`[Auto-complete] Failed for proposal ${proposal.id}:`, err.message);
    }
  }

  res.json({ message: `Processed ${processed} expired review(s)`, processed });
}

module.exports = { markDone, confirmCompletion, disputeCompletion, listDisputed, resolveDispute, processExpiredReviews };
