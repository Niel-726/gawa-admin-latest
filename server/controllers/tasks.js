const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function listTasks(req, res) {
  const { status } = req.query;
  let query = supabase.from('job_tasks').select('*').eq('job_id', req.params.jobId);
  if (status) query = query.eq('status', status);
  query = query.order('created_at', { ascending: true });

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: (data || []).map(toCamelCase) });
}

async function createTask(req, res) {
  const { name, milestone, milestoneId } = req.body;
  if (!name) return res.status(400).json({ error: 'Task name is required' });

  const { data: job, error: jobErr } = await supabase
    .from('jobs')
    .select('id')
    .eq('id', req.params.jobId)
    .single();

  if (jobErr || !job) return res.status(404).json({ error: 'Job not found' });

  const { data, error } = await supabase
    .from('job_tasks')
    .insert({
      job_id: req.params.jobId,
      name: name.trim(),
      milestone: milestone?.trim() || null,
      milestone_id: milestoneId || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ data: toCamelCase(data), message: 'Task created' });
}

async function updateTask(req, res) {
  const { name, status, milestone, milestoneId } = req.body;
  if (!name && !status && milestone === undefined && milestoneId === undefined) {
    return res.status(400).json({ error: 'At least one field to update is required' });
  }

  const updates = {};
  if (name) updates.name = name.trim();
  if (status) updates.status = status;
  if (milestone !== undefined) updates.milestone = milestone?.trim() || null;
  if (milestoneId !== undefined) updates.milestone_id = milestoneId;

  const { data, error } = await supabase
    .from('job_tasks')
    .update(updates)
    .eq('id', req.params.id)
    .eq('job_id', req.params.jobId)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Task not found' });
  res.json({ data: toCamelCase(data), message: 'Task updated' });
}

async function deleteTask(req, res) {
  const { error } = await supabase
    .from('job_tasks')
    .delete()
    .eq('id', req.params.id)
    .eq('job_id', req.params.jobId);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Task deleted' });
}

async function updateTaskStatus(req, res) {
  const { status } = req.body;
  if (!status || !['pending', 'in_progress', 'completed'].includes(status)) {
    return res.status(400).json({ error: 'Status must be pending, in_progress, or completed' });
  }

  if (status === 'in_progress' || status === 'completed') {
    const { data: proposals } = await supabase
      .from('proposals')
      .select('id')
      .eq('job_id', req.params.jobId)
      .eq('status', 'accepted');

    if (proposals && proposals.length > 0) {
      const proposalIds = proposals.map(p => p.id);
      const { data: checkIn } = await supabase
        .from('job_check_ins')
        .select('id')
        .in('proposal_id', proposalIds)
        .eq('job_id', req.params.jobId)
        .limit(1);

      if (!checkIn || checkIn.length === 0) {
        return res.status(403).json({ error: 'Talent must check in before tasks can be started or completed' });
      }
    }
  }

  const { data, error } = await supabase
    .from('job_tasks')
    .update({ status })
    .eq('id', req.params.id)
    .eq('job_id', req.params.jobId)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Task not found' });
  res.json({ data: toCamelCase(data), message: `Task status updated to ${status}` });
}

module.exports = { listTasks, createTask, updateTask, deleteTask, updateTaskStatus };
