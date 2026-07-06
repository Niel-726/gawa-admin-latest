const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');
const { createAuditLog } = require('../middleware/auditLogger');

/**
 * GET /api/jobs/escalated
 * Returns all jobs with status = 'escalated', including:
 * - Job details
 * - Talent/contractor info (from accepted proposal)
 * - Client info
 * - Submitted proof files
 * - Timestamps
 */
async function listEscalatedJobs(req, res) {
  const { page = 1, limit = 20 } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  // Fetch escalated jobs
  const { data: jobs, error, count } = await supabase
    .from('jobs')
    .select('*', { count: 'exact' })
    .eq('status', 'escalated')
    .order('updated_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });

  if (!jobs || jobs.length === 0) {
    return res.json({ data: [], pagination: { total: 0, page: +page, limit: +limit, totalPages: 0 } });
  }

  // Collect IDs for enrichment
  const clientIds = [...new Set(jobs.map((j) => j.client_id))];
  const jobIds = jobs.map((j) => j.id);

  // Fetch all accepted proposals for these jobs (the talent who was hired)
  const { data: proposals } = await supabase
    .from('proposals')
    .select('*')
    .in('job_id', jobIds)
    .in('status', ['accepted']);

  const talentIds = [...new Set((proposals || []).map((p) => p.talent_id))];

  // Fetch client and talent profiles in parallel
  const profileIds = [...new Set([...clientIds, ...talentIds])];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, name, email, phone, location, rating, skills, role')
    .in('id', profileIds);

  const profileMap = {};
  (profiles || []).forEach((p) => {
    profileMap[p.id] = { name: p.name, email: p.email, phone: p.phone, location: p.location, rating: p.rating, skills: p.skills, role: p.role };
  });

  // Map proposals by job_id
  const proposalByJob = {};
  (proposals || []).forEach((p) => {
    if (!proposalByJob[p.job_id]) {
      proposalByJob[p.job_id] = [];
    }
    proposalByJob[p.job_id].push({
      ...toCamelCase(p),
      talentInfo: profileMap[p.talent_id] || { name: p.talent_id },
    });
  });

  // Build response
  const enriched = jobs.map((job) => {
    const clientInfo = profileMap[job.client_id] || { name: job.client_id };
    const jobProposals = proposalByJob[job.id] || [];
    const acceptedProposal = jobProposals[0] || null;

    // Parse proof_of_completion — could be a JSON array or a single string
    let proofFiles = [];
    if (acceptedProposal?.proofOfCompletion) {
      try {
        const parsed = JSON.parse(acceptedProposal.proofOfCompletion);
        proofFiles = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        proofFiles = [{ type: 'document', url: acceptedProposal.proofOfCompletion, label: 'Proof of Completion' }];
      }
    }

    return {
      ...toCamelCase(job),
      clientInfo,
      talent: acceptedProposal
        ? {
            ...acceptedProposal,
            talentInfo: profileMap[acceptedProposal.talentId] || { name: acceptedProposal.talentId },
            proofFiles,
          }
        : null,
      proposals: jobProposals,
    };
  });

  res.json({
    data: enriched,
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

/**
 * POST /api/jobs/:id/resolve
 * Resolve an escalated job with action 'approve' or 'reject'.
 * - 'approve': releases payment to talent, marks job as finished
 * - 'reject': flags job for investigation, changes status to 'flagged'
 */
async function resolveEscalatedJob(req, res) {
  const { id } = req.params;
  const { action, adminNote } = req.body;

  if (!action || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Action must be "approve" or "reject"' });
  }
  if (!adminNote || !adminNote.trim()) {
    return res.status(400).json({ error: 'Admin note is required' });
  }

  // Fetch the escalated job
  const { data: job, error: jobErr } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', id)
    .eq('status', 'escalated')
    .single();

  if (jobErr || !job) {
    return res.status(404).json({ error: 'Escalated job not found' });
  }

  // Fetch accepted proposal to identify the talent
  const { data: acceptedProposal } = await supabase
    .from('proposals')
    .select('*')
    .eq('job_id', id)
    .eq('status', 'accepted')
    .maybeSingle();

  // Enrich with profile names for audit
  const { data: clientProfile } = await supabase
    .from('profiles')
    .select('name, email')
    .eq('id', job.client_id)
    .single();

  let talentProfile = null;
  if (acceptedProposal) {
    const { data: tp } = await supabase
      .from('profiles')
      .select('name, email')
      .eq('id', acceptedProposal.talent_id)
      .single();
    talentProfile = tp;
  }

  if (action === 'approve') {
    // --- APPROVE: Release payment and mark job as finished ---

    // Create a transaction record for the payment release
    const { data: transaction, error: txnErr } = await supabase
      .from('transactions')
      .insert({
        type: 'job_payment',
        amount: job.budget || 0,
        status: 'completed',
        payment_method: 'wallet',
        user_id: acceptedProposal?.talent_id || job.client_id,
        related_id: job.id,
        related_type: 'job',
        description: `Payment released for job "${job.title}" — escalated resolution approved by admin ${req.user.name}`,
        net_amount: job.budget || 0,
      })
      .select()
      .single();

    if (txnErr) {
      return res.status(500).json({ error: 'Failed to process payment: ' + txnErr.message });
    }

    // Update job status to finished
    const { data: updatedJob, error: updateErr } = await supabase
      .from('jobs')
      .update({
        status: 'finished',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    // Update proposal completion_status to 'verified'
    if (acceptedProposal) {
      await supabase
        .from('proposals')
        .update({ completion_status: 'verified' })
        .eq('id', acceptedProposal.id);
    }

    // Log the audit action
    await createAuditLog({
      agentId: req.user.id,
      agentName: req.user.name,
      action: 'approve_payment',
      module: 'escalated-jobs',
      targetId: id,
      targetType: 'job',
      description: `Approved payment release for escalated job "${job.title}". Note: ${adminNote.trim()}`,
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });

    res.json({
      data: toCamelCase(updatedJob),
      message: `Payment approved for job "${job.title}". Funds released to ${talentProfile?.name || 'talent'}.`,
    });

  } else {
    // --- REJECT: Flag for investigation ---

    // Update job status to flagged
    const { data: updatedJob, error: updateErr } = await supabase
      .from('jobs')
      .update({
        status: 'flagged',
        flags: (job.flags || 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    // Log the audit action
    await createAuditLog({
      agentId: req.user.id,
      agentName: req.user.name,
      action: 'reject_investigation',
      module: 'escalated-jobs',
      targetId: id,
      targetType: 'job',
      description: `Rejected escalated job "${job.title}" — flagged for investigation. Note: ${adminNote.trim()}`,
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });

    // Create a notification entry for the rejection
    await supabase.from('notifications').insert({
      type: 'moderation_decision',
      title: 'Escalated Job Rejected',
      description: `Job "${job.title}" has been flagged for investigation. Admin note: ${adminNote.trim()}`,
      link: `/jobs/${id}`,
      actor_name: req.user.name,
    });

    res.json({
      data: toCamelCase(updatedJob),
      message: `Job "${job.title}" has been flagged for investigation. Both parties will be notified.`,
    });
  }
}

module.exports = { listEscalatedJobs, resolveEscalatedJob };
