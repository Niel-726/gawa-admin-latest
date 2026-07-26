const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function enrichJobs(jobs) {
  if (!jobs || jobs.length === 0) return [];
  const userIds = new Set();
  const categoryIds = new Set();
  const jobIds = jobs.map(j => j.id);
  jobs.forEach(j => {
    if (j.client_id) userIds.add(j.client_id);
    if (j.category_id) categoryIds.add(j.category_id);
  });

  const [userRes, catRes, skillsRes, proposalRes] = await Promise.all([
    userIds.size > 0 ? supabase.from('profiles').select('id, name').in('id', [...userIds]) : { data: [] },
    categoryIds.size > 0 ? supabase.from('categories').select('id, name').in('id', [...categoryIds]) : { data: [] },
    jobIds.length > 0 ? supabase.from('entity_skills').select('entity_id, skills(skill_name)').eq('entity_type', 'job').in('entity_id', jobIds) : { data: [] },
    jobIds.length > 0 ? supabase.from('proposals').select('job_id').in('job_id', jobIds) : { data: [] },
  ]);

  const userMap = {};
  (userRes.data || []).forEach(u => { userMap[u.id] = u.name; });
  const catMap = {};
  (catRes.data || []).forEach(c => { catMap[c.id] = c.name; });
  const skillsByJob = {};
  (skillsRes.data || []).forEach(es => {
    if (!skillsByJob[es.entity_id]) skillsByJob[es.entity_id] = [];
    if (es.skills?.skill_name) skillsByJob[es.entity_id].push(es.skills.skill_name);
  });
  const propCount = {};
  (proposalRes.data || []).forEach(p => { propCount[p.job_id] = (propCount[p.job_id] || 0) + 1; });

  return jobs.map(j => ({
    ...toCamelCase(j),
    clientName: userMap[j.client_id] || j.client_id,
    category: catMap[j.category_id] || j.category_id,
    skills: skillsByJob[j.id] || [],
    proposalCount: propCount[j.id] || 0,
  }));
}

async function listJobs(req, res) {
  const { page = 1, limit = 20, status, clientId, search, type, participantId } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  let query = supabase.from('jobs').select('*', { count: 'exact' });
  if (status) query = query.eq('status', status);
  if (type) query = query.eq('type', type);
  if (participantId) {
    const { data: proposals } = await supabase
      .from('proposals')
      .select('job_id')
      .eq('talent_id', participantId);
    const jobIds = [...new Set((proposals || []).map(p => p.job_id))];
    if (jobIds.length > 0) {
      query = query.or(`client_id.eq.${participantId},id.in.(${jobIds.join(',')})`);
    } else {
      query = query.eq('client_id', participantId);
    }
  } else if (clientId || req.query.userId) {
    query = query.eq('client_id', clientId || req.query.userId);
  }
  if (search) query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });

  const enriched = await enrichJobs(data || []);

  // If filtering by contractor-based, also fetch contractor info and milestone progress
  if (type === 'contractor-based' && enriched.length > 0) {
    const jobIds = data.map((j) => j.id);

    // Fetch accepted proposals
    const { data: proposals } = await supabase
      .from('proposals')
      .select('*')
      .in('job_id', jobIds)
      .eq('status', 'accepted');

    // Build contractor name map
    const contractorIds = [...new Set((proposals || []).map((p) => p.talent_id))];
    const contractorMap = {};
    if (contractorIds.length > 0) {
      const { data: contractors } = await supabase
        .from('profiles')
        .select('id, name')
        .in('id', contractorIds);
      if (contractors) contractors.forEach((c) => { contractorMap[c.id] = c.name; });
    }

    // Map accepted proposal by job
    const acceptedByJob = {};
    (proposals || []).forEach((p) => {
      if (!acceptedByJob[p.job_id]) {
        acceptedByJob[p.job_id] = {
          contractorName: contractorMap[p.talent_id] || 'Unknown',
          amount: p.amount,
        };
      }
    });

    // Fetch milestone task counts per job
    const { data: allTasks } = await supabase
      .from('job_tasks')
      .select('job_id, status')
      .in('job_id', jobIds);

    const taskCountByJob = {};
    (allTasks || []).forEach((t) => {
      if (!taskCountByJob[t.job_id]) {
        taskCountByJob[t.job_id] = { total: 0, completed: 0, disputed: 0 };
      }
      taskCountByJob[t.job_id].total++;
      if (t.status === 'completed') taskCountByJob[t.job_id].completed++;
      if (t.status === 'disputed') taskCountByJob[t.job_id].disputed++;
    });

    // Attach enrichment to each job
    for (const job of enriched) {
      const accepted = acceptedByJob[job.id];
      const tc = taskCountByJob[job.id] || { total: 0, completed: 0, disputed: 0 };
      job.contractorName = accepted?.contractorName || null;
      job.contractorBid = accepted?.amount || null;
      job.milestones = tc;
      job.milestoneProgress = tc.total > 0 ? Math.round((tc.completed / tc.total) * 100) : 0;
      job.hasDisputedMilestones = tc.disputed > 0;
    }
  }

  res.json({
    data: enriched,
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

async function getJobById(req, res) {
  const { data: job, error } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !job) return res.status(404).json({ error: 'Job not found' });

  // Fetch proposals for this job
  const { data: proposals } = await supabase
    .from('proposals')
    .select('*')
    .eq('job_id', req.params.id)
    .order('submitted_at', { ascending: false });

  // Enrich proposals with talent names
  let enrichedProposals = [];
  if (proposals && proposals.length > 0) {
    const talentIds = [...new Set(proposals.map(p => p.talent_id))];
    const { data: talents } = await supabase
      .from('profiles')
      .select('id, name')
      .in('id', talentIds);
    const talentMap = {};
    if (talents) talents.forEach(t => { talentMap[t.id] = t.name; });

    enrichedProposals = proposals.map(p => {
      const camel = toCamelCase(p);
      let proofFiles = [];
      if (camel.proofOfCompletion) {
        try { proofFiles = JSON.parse(camel.proofOfCompletion); } catch { proofFiles = [camel.proofOfCompletion]; }
      }
      return { ...camel, proofFiles, talentName: talentMap[p.talent_id] || p.talent_id };
    });
  }

  // Fetch tasks for this job
  const { data: tasks } = await supabase
    .from('job_tasks')
    .select('*')
    .eq('job_id', req.params.id)
    .order('created_at', { ascending: true });

  // Fetch check-in for the accepted proposal
  let checkIn = null;
  const acceptedProposal = (proposals || []).find(p => p.status === 'accepted');
  if (acceptedProposal) {
    const { data: ci } = await supabase
      .from('job_check_ins')
      .select('*')
      .eq('proposal_id', acceptedProposal.id)
      .eq('job_id', req.params.id)
      .order('checked_in_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (ci) checkIn = toCamelCase(ci);
  }

  const enriched = await enrichJobs([job]);
  res.json({
    data: {
      ...enriched[0],
      proposalCount: (proposals || []).length,
      acceptedProposalId: acceptedProposal?.id || null,
      proposals: enrichedProposals,
      checkIn,
      tasks: (tasks || []).map(t => ({
        id: t.id,
        jobId: t.job_id,
        name: t.name,
        status: t.status,
        milestone: t.milestone,
        proofFiles: t.proof_files || [],
        createdAt: t.created_at,
      })),
    },
  });
}

async function flagJob(req, res) {
  const { data: job, error: fetchErr } = await supabase
    .from('jobs')
    .select('flags')
    .eq('id', req.params.id)
    .single();

  if (fetchErr || !job) return res.status(404).json({ error: 'Job not found' });

  const { data, error } = await supabase
    .from('jobs')
    .update({ flags: (job.flags || 0) + 1, status: 'flagged', updated_at: new Date().toISOString() })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: toCamelCase(data), message: 'Job flagged' });
}

async function removeJob(req, res) {
  const { error } = await supabase.from('jobs').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Job removed' });
}

module.exports = { listJobs, getJobById, flagJob, removeJob };
