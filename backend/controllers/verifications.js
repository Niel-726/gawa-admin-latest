const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function enrichVerifications(verifications) {
  if (!verifications || verifications.length === 0) return [];
  const userIds = new Set();
  verifications.forEach(v => {
    if (v.user_id) userIds.add(v.user_id);
    if (v.reviewer_id) userIds.add(v.reviewer_id);
  });

  let userMap = {};
  if (userIds.size > 0) {
    const { data: users } = await supabase.from('profiles').select('id, name, role').in('id', [...userIds]);
    if (users) users.forEach(u => { userMap[u.id] = u; });
  }

  return verifications.map(v => ({
    ...toCamelCase(v),
    userName: userMap[v.user_id]?.name || v.user_id,
    userRole: userMap[v.user_id]?.role || null,
    reviewerName: userMap[v.reviewer_id]?.name || null,
  }));
}

async function listVerifications(req, res) {
  const { page = 1, limit = 20, status, type } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  let query = supabase.from('verifications').select('*', { count: 'exact' });
  if (status) query = query.eq('status', status);
  if (type) query = query.eq('type', type);

  const { data, error, count } = await query
    .order('submitted_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });
  res.json({
    data: await enrichVerifications(data || []),
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

async function getVerificationById(req, res) {
  const { data: ver, error } = await supabase
    .from('verifications')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !ver) return res.status(404).json({ error: 'Verification not found' });
  const enriched = await enrichVerifications([ver]);
  res.json({ data: enriched[0] });
}

async function approveVerification(req, res) {
  const { remarks } = req.body;

  const { data, error } = await supabase
    .from('verifications')
    .update({
      status: 'approved',
      reviewer_id: req.user?.id || null,
      remarks: remarks || '',
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Verification not found' });
  const enriched = await enrichVerifications([data]);
  res.json({ data: enriched[0], message: 'Verification approved' });
}

async function rejectVerification(req, res) {
  const { remarks } = req.body;
  if (!remarks) return res.status(400).json({ error: 'Remarks are required when rejecting' });

  const { data, error } = await supabase
    .from('verifications')
    .update({
      status: 'rejected',
      reviewer_id: req.user?.id || null,
      remarks,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Verification not found' });
  const enriched = await enrichVerifications([data]);
  res.json({ data: enriched[0], message: 'Verification rejected' });
}

module.exports = { listVerifications, getVerificationById, approveVerification, rejectVerification };
