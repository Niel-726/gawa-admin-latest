const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function listIncidents(req, res) {
  const { agentId, module, action, startDate, endDate } = req.query;
  let query = supabase.from('incident_logs').select('*');
  if (agentId) query = query.eq('agent_id', agentId);
  if (module) query = query.eq('module', module);
  if (action) query = query.eq('action', action);
  if (startDate) query = query.gte('created_at', startDate);
  if (endDate) query = query.lte('created_at', endDate);
  query = query.order('created_at', { ascending: false });

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: data.map(toCamelCase) });
}

async function exportIncidents(req, res) {
  const { agentId, module, action, startDate, endDate } = req.query;
  let query = supabase.from('incident_logs').select('*');
  if (agentId) query = query.eq('agent_id', agentId);
  if (module) query = query.eq('module', module);
  if (action) query = query.eq('action', action);
  if (startDate) query = query.gte('created_at', startDate);
  if (endDate) query = query.lte('created_at', endDate);
  query = query.order('created_at', { ascending: false });

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });

  const csvHeader = 'ID,Agent,Action,Module,Description,Created\n';
  const csvRows = (data || [])
    .map(r => `"${r.id}","${r.agent_name}","${r.action}","${r.module}","${(r.description || '').replace(/"/g, '""')}","${r.created_at}"`)
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="incident-logs.csv"');
  res.send(csvHeader + csvRows);
}

module.exports = { listIncidents, exportIncidents };
