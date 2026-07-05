const { createClient } = require('@supabase/supabase-js');
const config = require('../config');

if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
  console.error('[Supabase] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment');
  process.exit(1);
}

const supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
  global: {
    headers: {
      Authorization: `Bearer ${config.supabaseServiceRoleKey}`,
    },
  },
});

module.exports = supabase;
