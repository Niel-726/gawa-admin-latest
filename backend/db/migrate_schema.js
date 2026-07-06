// ============================================================================
// Quick schema migration — run this if schema.sql hasn't been applied
// to the Supabase database yet. Adds missing columns/tables.
// Usage: node backend/db/migrate_schema.js
// ============================================================================

const supabase = require('./supabase');

async function migrate() {
  console.log('=== Applying Schema Migrations ===\n');

  const migrations = [
    // Profiles columns
    `ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS display_id text`,
    `ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text`,
    `ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS hourly_rate numeric(10,2)`,
    `ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS availability text CHECK (availability IN ('available','busy')) DEFAULT 'available'`,
    `ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS portfolio_items jsonb DEFAULT '[]'::jsonb`,

    // Jobs columns
    `ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS display_id text`,

    // Listings columns
    `ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS display_id text`,

    // Rentals columns
    `ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS display_id text`,
  ];

  for (const sql of migrations) {
    const { error } = await supabase.rpc('exec_sql', { sql_text: sql });
    if (error) {
      // Fallback: try raw query if RPC isn't available
      const { error: rawErr } = await supabase.from('_migrations').select('*').limit(0).then(async () => {
        const { error } = await supabase.rpc('exec', { query: sql });
        return { error };
      }).catch(() => ({ error }));

      if (rawErr || error) {
        console.log(`  ⚠ Could not run via RPC: ${error?.message || rawErr?.message}`);
        console.log(`  → Please run this SQL in Supabase SQL Editor:\n    ${sql}\n`);
      }
    } else {
      console.log(`  ✓ ${sql.split('\n')[0].substring(0, 80)}...`);
    }
  }

  console.log('\n=== Migration Complete ===');
  console.log('If any columns show warnings above, open your Supabase Dashboard → SQL Editor');
  console.log('and run the full contents of backend/db/schema.sql');
}

migrate().catch(console.error);
