const supabase = require('../db/supabase');

async function listUsers(req, res) {
  const { page = 1, limit = 20, role, status, verified, search } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  let query = supabase.from('profiles').select('*', { count: 'exact' })
    .not('role', 'in', '("admin","customer_support")');
  if (role) query = query.eq('role', role);
  if (status) query = query.eq('status', status);
  if (verified !== undefined) query = query.eq('verified', verified === 'true');
  if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });
  res.json({
    data: data.map(u => ({
      ...u,
      displayId: u.display_id,
      notes: [],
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
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !user) return res.status(404).json({ error: 'User not found' });

  const { data: notes } = await supabase
    .from('user_notes')
    .select('*')
    .eq('user_id', req.params.id);

  res.json({
    data: {
      ...user,
      displayId: user.display_id,
      notes: notes || [],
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

  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email,
    password: crypto.randomUUID().slice(0, 12),
    email_confirm: true,
    user_metadata: { name, role },
  });
  if (authError) return res.status(500).json({ error: authError.message });

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.user.id)
    .single();

  res.status(201).json({ data: profile, message: 'User invited successfully' });
}

module.exports = {  listUsers, getUserById, updateUser, suspendUser, reinstateUser, deleteUser, inviteUser, flagUser,
  listEscalatedUsers, escalateToDeletion, removeFromEscalation, adminResetPassword,
};
