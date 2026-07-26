const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function checkIn(req, res) {
  const { id } = req.params;
  const { proposalId } = req.body;

  if (!proposalId) return res.status(400).json({ error: 'proposalId is required' });

  const { data: proposal, error: propErr } = await supabase
    .from('proposals')
    .select('id, job_id, talent_id, status')
    .eq('id', proposalId)
    .eq('job_id', id)
    .single();

  if (propErr || !proposal) return res.status(404).json({ error: 'Proposal not found for this job' });
  if (proposal.status !== 'accepted') return res.status(400).json({ error: 'Only accepted proposals can check in' });

  const { data: existing } = await supabase
    .from('job_check_ins')
    .select('id')
    .eq('proposal_id', proposalId)
    .eq('job_id', id)
    .single();

  if (existing) return res.status(409).json({ error: 'Already checked in for this job' });

  const { data, error } = await supabase
    .from('job_check_ins')
    .insert({
      proposal_id: proposalId,
      job_id: id,
      user_id: proposal.talent_id,
      ip_address: req.ip,
    })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ data: toCamelCase(data), message: 'Checked in successfully' });
}

async function getCheckInStatus(req, res) {
  const { id } = req.params;
  const { proposalId } = req.query;

  let query = supabase.from('job_check_ins').select('*').eq('job_id', id);
  if (proposalId) query = query.eq('proposal_id', proposalId);

  const { data, error } = await query.order('checked_in_at', { ascending: false }).limit(1).maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: data ? toCamelCase(data) : null });
}

module.exports = { checkIn, getCheckInStatus };
