const supabase = require('../db/supabase');
const crypto = require('crypto');
const { toCamelCase } = require('../utilities/helpers');

async function listUsers(req, res) {
  const { page = 1, limit = 20, role, status, verified, search } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  let query = supabase.from('profiles').select('id, name, email, phone, location, role, status, verified, avatar_url, bio, hourly_rate, availability, portfolio_items, flags, suspended_until, suspension_reason, escalated_to_deletion, created_at, display_id, galaw_points, rating, total_jobs', { count: 'exact' })
    .not('role', 'in', '("admin","customer_support")');
  if (role) query = query.eq('role', role);
  if (status) query = query.eq('status', status);
  if (verified !== undefined) query = query.eq('verified', verified === 'true');
  if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });

  const userIds = (data || []).map(u => u.id);
  const rolesByUser = {};

  if (userIds.length > 0) {
    const { data: rolesRes } = await supabase.from('user_roles').select('user_id, roles(role_name)').in('user_id', userIds);

    (rolesRes || []).forEach(r => {
      if (!rolesByUser[r.user_id]) rolesByUser[r.user_id] = [];
      rolesByUser[r.user_id].push(r.roles?.role_name);
    });
  }

  const skillsMap = await fetchEntitySkills(userIds, 'profile');

  res.json({
    data: data.map(u => ({
      ...toCamelCase(u),
      displayId: u.display_id,
      notes: [],
      roles: rolesByUser[u.id] || [],
      roleProfiles: [],
      skills: skillsMap[u.id] || [],
      joinedAt: u.created_at,
      suspendedUntil: u.suspended_until,
      suspensionReason: u.suspension_reason,
    })),
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

async function getUserById(req, res) {
  const { data: user, error } = await supabase
    .from('profiles')
    .select('id, name, email, phone, location, role, status, verified, avatar_url, bio, hourly_rate, availability, portfolio_items, flags, suspended_until, suspension_reason, escalated_to_deletion, created_at, display_id, galaw_points, rating, total_jobs')
    .eq('id', req.params.id)
    .single();

  if (error || !user) return res.status(404).json({ error: 'User not found' });

  const [notesRes, rolesRes] = await Promise.all([
    supabase.from('user_notes').select('*').eq('user_id', req.params.id),
    supabase.from('user_roles').select('*, roles(role_name)').eq('user_id', req.params.id),
  ]);

  // Enrich notes with author names
  const rawNotes = notesRes.data || [];
  const noteAuthorIds = [...new Set(rawNotes.map(n => n.author_id).filter(Boolean))];
  let authorMap = {};
  if (noteAuthorIds.length > 0) {
    const { data: authors } = await supabase.from('profiles').select('id, name').in('id', noteAuthorIds);
    if (authors) authors.forEach(a => { authorMap[a.id] = a.name; });
  }
  const notes = rawNotes.map(n => ({ ...n, authorName: authorMap[n.author_id] || 'Admin' }));

  const skillsMap = await fetchEntitySkills([req.params.id], 'profile');

  res.json({
    data: {
      ...toCamelCase(user),
      displayId: user.display_id,
      notes,
      roles: (rolesRes.data || []).map(r => ({ ...r, roleName: r.roles?.role_name })),
      roleProfiles: [],
      skills: skillsMap[req.params.id] || [],
      joinedAt: user.created_at,
      suspendedUntil: user.suspended_until,
      suspensionReason: user.suspension_reason,
    },
  });
}

async function suspendUser(req, res) {
  const { duration = 7, reason = '' } = req.body;

  // Clamp duration between 1 and 90 days
  const days = Math.max(1, Math.min(90, Math.round(+duration || 7)));
  const suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  const updates = {
    status: 'suspended',
    suspended_until: suspendedUntil,
    suspension_reason: reason || null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'User not found' });

  res.json({
    data: {
      ...data,
      displayId: data.display_id,
      suspendedUntil: data.suspended_until,
      suspensionReason: data.suspension_reason,
    },
    message: `User suspended for ${days} day(s)`,
  });
}

async function reinstateUser(req, res) {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      status: 'verified',
      suspended_until: null,
      suspension_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'User not found' });
  res.json({ data: { ...data, displayId: data.display_id }, message: 'User reinstated' });
}

async function flagUser(req, res) {
  const { data: user, error: fetchErr } = await supabase
    .from('profiles')
    .select('flags')
    .eq('id', req.params.id)
    .single();

  if (fetchErr || !user) return res.status(404).json({ error: 'User not found' });

  const newFlags = (user.flags || 0) + 1;
  const { data, error } = await supabase
    .from('profiles')
    .update({ flags: newFlags, updated_at: new Date().toISOString() })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({
    data: { ...data, displayId: data.display_id, joinedAt: data.created_at, suspendedUntil: data.suspended_until, suspensionReason: data.suspension_reason },
    message: `User flagged (${newFlags} total flag(s))`,
  });
}

async function deleteUser(req, res) {
  const { error } = await supabase.auth.admin.deleteUser(req.params.id);
  if (error) return res.status(404).json({ error: 'User not found or could not be deleted' });
  res.json({ message: 'User deleted' });
}

async function listEscalatedUsers(req, res) {
  const now = new Date().toISOString();

  // Users whose suspension has expired (suspended_until is in the past and not null)
  // Also include users who were suspended before the duration-tracking feature was added
  // (their suspended_until is null) — they have no expiry so they're effectively indefinite
  const { data: expired, error: expiredErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('status', 'suspended')
    .lt('suspended_until', now)
    .not('suspended_until', 'is', null)
    .order('suspended_until', { ascending: false });

  if (expiredErr) return res.status(500).json({ error: expiredErr.message });

  // Also fetch already-escalated users
  const { data: escalated, error: escalatedErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('escalated_to_deletion', true);

  if (escalatedErr) return res.status(500).json({ error: escalatedErr.message });

  const mapUser = (u) => ({
    ...u,
    displayId: u.display_id,
    joinedAt: u.created_at,
    suspendedUntil: u.suspended_until,
    suspensionReason: u.suspension_reason,
  });

  res.json({
    data: {
      expiredSuspensions: (expired || []).map(mapUser),
      escalatedToDeletion: (escalated || []).map(mapUser),
    },
    pagination: { total: (expired?.length || 0) + (escalated?.length || 0) },
  });
}

async function escalateToDeletion(req, res) {
  const { data: user, error: fetchErr } = await supabase
    .from('profiles')
    .select('id, status, suspended_until')
    .eq('id', req.params.id)
    .single();

  if (fetchErr || !user) return res.status(404).json({ error: 'User not found' });
  if (user.status !== 'suspended') {
    return res.status(400).json({ error: 'User is not suspended' });
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      escalated_to_deletion: true,
      status: 'archived',
      updated_at: new Date().toISOString(),
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });

  res.json({
    data: {
      ...data,
      displayId: data.display_id,
      joinedAt: data.created_at,
      suspendedUntil: data.suspended_until,
      suspensionReason: data.suspension_reason,
    },
    message: 'User escalated to deletion queue',
  });
}

async function removeFromEscalation(req, res) {
  const { action } = req.body; // 'reinstate', 'keep_suspended', or 'delete_permanently'

  if (action === 'delete_permanently') {
    // Delete via Supabase Auth admin API
    const { error } = await supabase.auth.admin.deleteUser(req.params.id);
    if (error) return res.status(404).json({ error: 'User not found or could not be deleted' });
    return res.json({ message: 'User permanently deleted' });
  }

  const updates = {
    escalated_to_deletion: false,
    updated_at: new Date().toISOString(),
  };

  if (action === 'reinstate') {
    updates.status = 'verified';
    updates.suspended_until = null;
    updates.suspension_reason = null;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'User not found' });

  res.json({
    data: {
      ...data,
      displayId: data.display_id,
      joinedAt: data.created_at,
      suspendedUntil: data.suspended_until,
      suspensionReason: data.suspension_reason,
    },
    message: action === 'reinstate' ? 'User reinstated from escalation' : 'User removed from escalation queue',
  });
}

async function updateUser(req, res) {
  const { name, phone, location } = req.body;
  const updates = { updated_at: new Date().toISOString() };
  if (name !== undefined) updates.name = name;
  if (phone !== undefined) updates.phone = phone;
  if (location !== undefined) updates.location = location;

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'User not found' });

  res.json({
    data: {
      ...data,
      displayId: data.display_id,
      joinedAt: data.created_at,
      suspendedUntil: data.suspended_until,
      suspensionReason: data.suspension_reason,
    },
    message: 'Profile updated successfully',
  });
}

async function adminResetPassword(req, res) {
  const { newPassword } = req.body;
  const { error } = await supabase.auth.admin.updateUserById(req.params.id, { password: newPassword });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Password reset successful' });
}

async function inviteUser(req, res) {
  const { name, email, role } = req.body;
  if (!name || !email || !role) return res.status(400).json({ error: 'Name, email, and role are required' });
  if (!['admin', 'customer_support'].includes(role)) return res.status(400).json({ error: 'Role must be admin or customer_support' });

  const { data: existing } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email.toLowerCase())
    .maybeSingle();

  if (existing) return res.status(409).json({ error: 'User with this email already exists' });

  const generatedPassword = crypto.randomUUID().slice(0, 12);
  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email,
    password: generatedPassword,
    email_confirm: true,
    user_metadata: { name, role },
  });
  if (authError) return res.status(500).json({ error: authError.message });

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.user.id)
    .single();

  res.status(201).json({ data: { ...profile, generatedPassword }, message: 'User invited successfully' });
}

async function fetchEntitySkills(entityIds, entityType = 'profile') {
  if (!entityIds || entityIds.length === 0) return {};
  const { data } = await supabase
    .from('entity_skills')
    .select('entity_id, skills(skill_name)')
    .eq('entity_type', entityType)
    .in('entity_id', entityIds);

  const map = {};
  (data || []).forEach(es => {
    if (!map[es.entity_id]) map[es.entity_id] = [];
    if (es.skills?.skill_name) map[es.entity_id].push(es.skills.skill_name);
  });
  return map;
}

async function listUserProposals(req, res) {
  const { id } = req.params;

  const { data: proposals, error } = await supabase
    .from('proposals')
    .select(`
      *,
      job:job_id ( display_id, title, type, status, budget, client_id )
    `)
    .eq('talent_id', id)
    .order('submitted_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  const clientIds = [...new Set((proposals || []).map(p => p.job?.client_id).filter(Boolean))];
  const clientNameMap = {};
  if (clientIds.length > 0) {
    const { data: clients } = await supabase
      .from('profiles')
      .select('id, name')
      .in('id', clientIds);
    for (const c of clients || []) {
      clientNameMap[c.id] = c.name;
    }
  }

  const enriched = (proposals || []).map(p => ({
    ...toCamelCase(p),
    job: p.job ? {
      ...toCamelCase(p.job),
      clientName: clientNameMap[p.job.client_id] || p.job.client_id,
    } : null,
  }));

  res.json({ data: enriched });
}

module.exports = { listUsers, getUserById, updateUser, suspendUser, reinstateUser, deleteUser, inviteUser, flagUser,
  listEscalatedUsers, escalateToDeletion, removeFromEscalation, adminResetPassword, listUserProposals,
};
