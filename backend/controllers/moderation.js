const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function listFlaggedContent(req, res) {
  const { type, status } = req.query;
  let query = supabase.from('reports').select('*');
  if (type) query = query.eq('type', type);
  if (status) query = query.eq('status', status);
  else query = query.in('status', ['pending', 'under-review']);
  query = query.order('created_at', { ascending: false });

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: data.map(toCamelCase) });
}

async function moderateContent(req, res) {
  const { decision, decisionNotes } = req.body;
  if (!decision || !['keep', 'remove', 'warn'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be keep, remove, or warn' });
  }

  const { data, error } = await supabase
    .from('reports')
    .update({
      status: 'resolved',
      decision,
      decision_notes: decisionNotes || '',
      resolved_at: new Date().toISOString(),
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Content not found' });
  res.json({ data: toCamelCase(data), message: `Content moderated: ${decision}` });
}

module.exports = { listFlaggedContent, moderateContent };
