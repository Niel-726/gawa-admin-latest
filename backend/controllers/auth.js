const supabase = require('../db/supabase');

async function login(req, res) {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return res.status(401).json({ error: 'Invalid email or password' });

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();

  res.json({
    data: {
      token: data.session.access_token,
      user: profile || { id: data.user.id, email: data.user.email, name: data.user.email, role: 'client' },
    },
  });
}

async function requestPasswordReset(req, res) {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) return res.status(400).json({ error: error.message });

  res.json({ message: 'Password reset email sent' });
}

async function resetPassword(req, res) {
  const { accessToken, newPassword } = req.body;
  if (!accessToken || !newPassword) return res.status(400).json({ error: 'Access token and new password are required' });

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return res.status(400).json({ error: error.message });

  res.json({ message: 'Password reset successful' });
}

function me(req, res) {
  res.json({ data: req.user });
}

module.exports = { login, requestPasswordReset, resetPassword, me };
