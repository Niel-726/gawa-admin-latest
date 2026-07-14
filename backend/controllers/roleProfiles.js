const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function enrichProfiles(profiles) {
  if (!profiles || profiles.length === 0) return [];
  const userIds = new Set();
  profiles.forEach(p => { if (p.user_id) userIds.add(p.user_id); });

  const userMap = {};
  if (userIds.size > 0) {
    const { data: users } = await supabase.from('profiles').select('id, name').in('id', [...userIds]);
    if (users) users.forEach(u => { userMap[u.id] = u.name; });
  }

  return profiles.map(p => ({ ...toCamelCase(p), userName: userMap[p.user_id] || p.user_id }));
}

async function listRoleProfiles(req, res) {
  const { roleType, userId } = req.query;
  let query = supabase.from('role_profiles').select('*');
  if (roleType) query = query.eq('role_type', roleType);
  if (userId) query = query.eq('user_id', userId);
  query = query.order('created_at', { ascending: false });

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: await enrichProfiles(data || []) });
}

async function getRoleProfileById(req, res) {
  const { data, error } = await supabase.from('role_profiles').select('*').eq('profile_id', req.params.id).single();
  if (error || !data) return res.status(404).json({ error: 'Role profile not found' });
  const enriched = await enrichProfiles([data]);
  res.json({ data: enriched[0] });
}

async function updateRoleProfile(req, res) {
  const { following, followers, completedJobs, averageRating, meta } = req.body;
  const updates = {};

  if (following !== undefined) updates.following = following;
  if (followers !== undefined) updates.followers = followers;
  if (completedJobs !== undefined) updates.completed_jobs = completedJobs;
  if (averageRating !== undefined) updates.average_rating = averageRating;
  if (meta !== undefined) updates.meta = meta;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'At least one field to update is required' });
  }

  const { data, error } = await supabase.from('role_profiles').update(updates).eq('profile_id', req.params.id).select().single();
  if (error || !data) return res.status(404).json({ error: 'Role profile not found' });
  const enriched = await enrichProfiles([data]);
  res.json({ data: enriched[0] });
}

module.exports = { listRoleProfiles, getRoleProfileById, updateRoleProfile };
