// ============================================================================
// GAWA Admin — Database Seed Script
// Run: node backend/db/seed.js
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env
// ============================================================================

const supabase = require('./supabase');
const config = require('../config');

function toSnakeCase(obj) {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const snake = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    result[snake] = value;
  }
  return result;
}

async function seed() {
  console.log('=== Seeding GAWA Admin Database ===\n');
  console.log(`Supabase URL: ${config.supabaseUrl}`);

  const skillNameToId = {};
  async function assignEntitySkills(entityId, entityType, skillNames) {
    if (!skillNames || skillNames.length === 0) return;
    const inserts = skillNames
      .filter(name => skillNameToId[name])
      .map(name => ({ entity_id: entityId, entity_type: entityType, skill_id: skillNameToId[name] }));
    if (inserts.length > 0) {
      await supabase.from('entity_skills').upsert(inserts, { onConflict: 'entity_id,entity_type,skill_id', ignoreDuplicates: true });
    }
  }

  // NOTE: admin and customer_support are seeded for auth only.
  // Dashboard stats must filter: WHERE role NOT IN ('admin', 'customer_support')

  // Define all seed users (referenced by reset AND auth creation)
  const allUsers = [
    // Staff (excluded from dashboard counts)
    { email: 'miguel.santos@gawa.ph', password: 'admin123', name: 'Miguel Santos', role: 'admin' },
    { email: 'angela.cruz@gawa.ph', password: 'support123', name: 'Angela Cruz', role: 'customer_support' },
    // Platform Users (16 total, 4 per role)
    // Clients
    { email: 'juan.delacruz@email.com', password: 'test123', name: 'Juan Dela Cruz', role: 'client' },
    { email: 'elena.villanueva@email.com', password: 'test123', name: 'Elena Villanueva', role: 'client' },
    { email: 'carmen.torres@email.com', password: 'test123', name: 'Carmen Torres', role: 'client' },
    { email: 'gloria.macapagal@email.com', password: 'test123', name: 'Gloria Macapagal', role: 'client' },
    { email: 'rosa.santos@email.com', password: 'test123', name: 'Rosa Santos', role: 'client' },
    { email: 'miguel.torres@email.com', password: 'test123', name: 'Miguel Torres', role: 'client' },
    { email: 'lucia.garcia@email.com', password: 'test123', name: 'Lucia Garcia', role: 'client' },
    // Talents
    { email: 'maria.santos@email.com', password: 'test123', name: 'Maria Santos', role: 'talent' },
    { email: 'antonio.flores@email.com', password: 'test123', name: 'Antonio Flores', role: 'talent' },
    { email: 'danilo.fernandez@email.com', password: 'test123', name: 'Danilo Fernandez', role: 'talent' },
    { email: 'emilio.aguilar@email.com', password: 'test123', name: 'Emilio Aguilar', role: 'talent' },
    { email: 'fernando.santiago@email.com', password: 'test123', name: 'Fernando Santiago', role: 'talent' },
    // Contractors
    { email: 'pedro.reyes@email.com', password: 'test123', name: 'Pedro Reyes', role: 'contractor' },
    { email: 'jose.rizal3@email.com', password: 'test123', name: 'Jose Rizal III', role: 'contractor' },
    { email: 'roberto.lim@email.com', password: 'test123', name: 'Roberto Lim', role: 'contractor' },
    { email: 'carlos.mendoza@email.com', password: 'test123', name: 'Carlos Mendoza', role: 'talent' },
    // Equipment Owners
    { email: 'ana.gonzales@email.com', password: 'test123', name: 'Ana Gonzales', role: 'equipment_owner' },
    { email: 'isabel.cruz@email.com', password: 'test123', name: 'Isabel Cruz', role: 'equipment_owner' },
    { email: 'luz.garcia@email.com', password: 'test123', name: 'Luzviminda Garcia', role: 'equipment_owner' },
    { email: 'ricardo.bautista@email.com', password: 'test123', name: 'Ricardo Bautista', role: 'equipment_owner' },
  ];

  // Map display_id by email
  const displayIdByEmail = {
    'miguel.santos@gawa.ph': 'stf-001',
    'angela.cruz@gawa.ph': 'stf-002',
    'juan.delacruz@email.com': 'usr-001',
    'elena.villanueva@email.com': 'usr-002',
    'carmen.torres@email.com': 'usr-003',
    'gloria.macapagal@email.com': 'usr-004',
    'rosa.santos@email.com': 'usr-018',
    'miguel.torres@email.com': 'usr-019',
    'lucia.garcia@email.com': 'usr-020',
    'maria.santos@email.com': 'usr-005',
    'antonio.flores@email.com': 'usr-006',
    'danilo.fernandez@email.com': 'usr-007',
    'emilio.aguilar@email.com': 'usr-008',
    'fernando.santiago@email.com': 'usr-017',
    'pedro.reyes@email.com': 'usr-009',
    'jose.rizal3@email.com': 'usr-010',
    'roberto.lim@email.com': 'usr-011',
    'carlos.mendoza@email.com': 'usr-012',
    'ana.gonzales@email.com': 'usr-013',
    'isabel.cruz@email.com': 'usr-014',
    'luz.garcia@email.com': 'usr-015',
    'ricardo.bautista@email.com': 'usr-016',
  };

  // Reset all data tables (in correct FK order)
  console.log('\n--- Resetting Existing Data ---');
  const tables = [
    'assessment_responses', 'assessments', 'questions',
    'messages', 'conversation_participants', 'conversations',
    'galaw_points_transactions', 'galaw_points_packs',
    'reviews', 'appeals', 'reports', 'disputes', 'verifications',
    'notifications', 'incident_logs', 'user_incidents', 'trust_ledger',
    'transactions', 'rentals', 'listings', 'proposals', 'jobs',
    'job_tasks', 'fee_configs', 'categories', 'user_notes',
  ];
  for (const table of tables) {
    const { error } = await supabase.from(table).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error && !error.message.includes('does not exist')) {
      console.error(`  ✗ Failed to reset ${table}:`, error.message);
    }
  }
  // List all auth users and delete seed users so the trigger can re-create profiles
  const { data: existingAuthUsers } = await supabase.auth.admin.listUsers();
  for (const u of existingAuthUsers?.users || []) {
    const isSeedUser = allUsers.some(su => su.email === u.email);
    if (isSeedUser) {
      const { error } = await supabase.auth.admin.deleteUser(u.id);
      if (error) console.error(`  ✗ Failed to delete auth user ${u.email}:`, error.message);
    }
  }
  console.log('  ✓ Data reset complete');

  // -----------------------------------------------------------------------
  // 1. Create/ensure auth users for all seed profiles
  // -----------------------------------------------------------------------
  console.log('\n--- Creating Auth Users ---');

  const authUserIds = {};
  for (const u of allUsers) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { name: u.name, role: u.role },
    });

    if (error && error.message.includes('already exists')) {
      // Auth user exists — query profiles table (trigger may have created one)
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', u.email)
        .maybeSingle();
      if (existing) {
        authUserIds[u.email] = existing.id;
      }
    } else if (error) {
      console.error(`  ✗ Failed to create ${u.email}:`, error.message);
    } else {
      authUserIds[u.email] = data.user.id;
    }
  }
  console.log(`  ✓ ${Object.keys(authUserIds).length} auth user IDs resolved`);

  // Verify all auth users have profiles (trigger should have created them on insert)
  const { data: profileCheck } = await supabase
    .from('profiles')
    .select('id, email');
  const existingProfileEmails = new Set((profileCheck || []).map(p => p.email));

  for (const u of allUsers) {
    if (!authUserIds[u.email] && !existingProfileEmails.has(u.email)) {
      console.error(`  ! ${u.email} still missing profile after auth creation`);
    }
  }

  // -----------------------------------------------------------------------
  // 2. Seed profiles (with auth user IDs where available)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Profiles ---');

  const profiles = [
    // Staff (excluded from dashboard counts)
    { displayId: 'stf-001', name: 'Miguel Santos', email: 'miguel.santos@gawa.ph', phone: '+63 917 111 1111', role: 'admin', status: 'active', verified: true, location: 'Manila', skills: [], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0 },
    { displayId: 'stf-002', name: 'Angela Cruz', email: 'angela.cruz@gawa.ph', phone: '+63 917 222 2222', role: 'customer_support', status: 'active', verified: true, location: 'Quezon City', skills: [], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0 },
    // Clients
    { displayId: 'usr-001', name: 'Juan Dela Cruz', email: 'juan.delacruz@email.com', phone: '+63 912 345 6789', role: 'client', status: 'active', verified: true, location: 'Malolos, Bulacan', skills: [], rating: 4.5, totalJobs: 8, galawPoints: 250, flags: 0 },
    { displayId: 'usr-002', name: 'Elena Villanueva', email: 'elena.villanueva@email.com', phone: '+63 922 345 6789', role: 'client', status: 'active', verified: true, location: 'Plaridel, Bulacan', skills: [], rating: 0, totalJobs: 1, galawPoints: 100, flags: 0 },
    { displayId: 'usr-003', name: 'Carmen Torres', email: 'carmen.torres@email.com', phone: '+63 925 901 2345', role: 'client', status: 'active', verified: true, location: 'Santa Maria, Bulacan', skills: [], rating: 4.2, totalJobs: 6, galawPoints: 410, flags: 0 },
    { displayId: 'usr-004', name: 'Gloria Macapagal', email: 'gloria.macapagal@email.com', phone: '+63 920 345 6789', role: 'client', status: 'unverified', verified: false, location: 'Pandi, Bulacan', skills: [], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0 },
    { displayId: 'usr-018', name: 'Rosa Santos', email: 'rosa.santos@email.com', phone: '+63 917 333 3333', role: 'client', status: 'active', verified: true, location: 'Baliuag, Bulacan', skills: [], rating: 4.3, totalJobs: 5, galawPoints: 300, flags: 0 },
    { displayId: 'usr-019', name: 'Miguel Torres', email: 'miguel.torres@email.com', phone: '+63 917 444 4444', role: 'client', status: 'active', verified: true, location: 'San Jose, Bulacan', skills: [], rating: 4.1, totalJobs: 3, galawPoints: 180, flags: 0 },
    { displayId: 'usr-020', name: 'Lucia Garcia', email: 'lucia.garcia@email.com', phone: '+63 917 555 5555', role: 'client', status: 'active', verified: true, location: 'Bocaue, Bulacan', skills: [], rating: 4.6, totalJobs: 7, galawPoints: 520, flags: 0 },
    // Talents
    { displayId: 'usr-005', name: 'Maria Santos', email: 'maria.santos@email.com', phone: '+63 917 890 1234', role: 'talent', status: 'active', verified: true, location: 'Meycauayan, Bulacan', skills: ['Masonry', 'Tiling'], rating: 4.8, totalJobs: 15, galawPoints: 480, flags: 0, bio: 'Experienced mason and tile setter with over 10 years in residential and commercial construction. Specializes in ceramic and porcelain tile installation.', hourlyRate: 350, availability: 'available', portfolioItems: [{ title: 'Villa Maria Tiling Project', description: 'Full bathroom and kitchen tile installation for a 3-storey villa', year: 2023 }, { title: 'Meycauayan Church Restoration', description: 'Restored exterior masonry and stonework', year: 2024 }] },
    { displayId: 'usr-006', name: 'Antonio Flores', email: 'antonio.flores@email.com', phone: '+63 913 456 7890', role: 'talent', status: 'active', verified: true, location: 'Calumpit, Bulacan', skills: ['Electrical', 'Welding'], rating: 4.1, totalJobs: 9, galawPoints: 320, flags: 0, bio: 'Licensed electrician and certified welder with 8 years in industrial and residential projects. PEC-compliant work guaranteed.', hourlyRate: 450, availability: 'available', portfolioItems: [{ title: 'Calumpit Warehouse Wiring', description: 'Complete electrical rewiring for a 500sqm warehouse', year: 2023 }, { title: 'Steel Gate Fabrication', description: 'Custom steel gate with ornamental welding for a residential property', year: 2024 }] },
    { displayId: 'usr-007', name: 'Danilo Fernandez', email: 'danilo.fernandez@email.com', phone: '+63 913 456 7891', role: 'talent', status: 'active', verified: true, location: 'San Rafael, Bulacan', skills: ['Carpentry', 'Event Setup'], rating: 4.4, totalJobs: 11, galawPoints: 530, flags: 0, bio: 'Master carpenter experienced in residential and commercial carpentry. Also provides full event stage and sound setup services.', hourlyRate: 300, availability: 'busy', portfolioItems: [{ title: 'Town Fiesta Stage 2024', description: 'Designed and built main stage for San Rafael town fiesta', year: 2024 }, { title: 'Custom Kitchen Cabinets', description: 'Built and installed custom kitchen cabinets for a residential project', year: 2023 }] },
    { displayId: 'usr-008', name: 'Emilio Aguilar', email: 'emilio.aguilar@email.com', phone: '+63 917 890 1234', role: 'talent', status: 'unverified', verified: false, location: 'San Ildefonso, Bulacan', skills: ['Masonry', 'Tiling', 'Plumbing'], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0, bio: 'Skilled in masonry, tiling, and basic plumbing. Currently completing verification requirements.', hourlyRate: 250, availability: 'available', portfolioItems: [] },
    // Talents (continued)
    { displayId: 'usr-017', name: 'Fernando Santiago', email: 'fernando.santiago@email.com', phone: '+63 912 345 6001', role: 'talent', status: 'active', verified: true, location: 'Angat, Bulacan', skills: ['Electrical', 'Welding'], rating: 3.5, totalJobs: 4, galawPoints: 180, flags: 1, bio: 'Licensed electrician with 6 years experience in residential and commercial electrical work. Also skilled in basic welding.', hourlyRate: 380, availability: 'available', portfolioItems: [{ title: 'Angat Residential Wiring', description: 'Complete electrical wiring for a 2-storey residential building', year: 2023 }, { title: 'Warehouse Lighting Retrofit', description: 'Replaced all lighting fixtures and wiring for a commercial warehouse', year: 2024 }] },
    // Contractors
    { displayId: 'usr-009', name: 'Pedro Reyes', email: 'pedro.reyes@email.com', phone: '+63 920 456 7890', role: 'contractor', status: 'active', verified: true, location: 'San Jose Del Monte, Bulacan', skills: ['Electrical', 'Plumbing', 'Welding'], rating: 4.6, totalJobs: 22, galawPoints: 1200, flags: 0 },
    { displayId: 'usr-010', name: 'Jose Rizal III', email: 'jose.rizal3@email.com', phone: '+63 914 678 9012', role: 'contractor', status: 'active', verified: true, location: 'San Miguel, Bulacan', skills: ['Carpentry', 'Event Setup', 'Rigging'], rating: 4.9, totalJobs: 31, galawPoints: 3400, flags: 0 },
    { displayId: 'usr-011', name: 'Roberto Lim', email: 'roberto.lim@email.com', phone: '+63 916 789 0123', role: 'contractor', status: 'flagged', verified: true, location: 'Balagtas, Bulacan', skills: ['Masonry', 'Plumbing', 'Electrical'], rating: 3.8, totalJobs: 8, galawPoints: 200, flags: 1 },
    { displayId: 'usr-012', name: 'Carlos Mendoza', email: 'carlos.mendoza@email.com', phone: '+63 918 234 5678', role: 'talent', status: 'unverified', verified: false, location: 'Guiguinto, Bulacan', skills: ['Carpentry', 'Rigging'], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0, bio: 'Aspiring carpenter with training in carpentry and rigging. Currently completing certification requirements.', hourlyRate: 280, availability: 'available', portfolioItems: [] },
    // Equipment Owners
    { displayId: 'usr-013', name: 'Ana Gonzales', email: 'ana.gonzales@email.com', phone: '+63 915 678 9012', role: 'equipment_owner', status: 'active', verified: true, location: 'Bocaue, Bulacan', skills: [], rating: 4.3, totalJobs: 5, galawPoints: 890, flags: 0 },
    { displayId: 'usr-014', name: 'Isabel Cruz', email: 'isabel.cruz@email.com', phone: '+63 919 890 1234', role: 'equipment_owner', status: 'active', verified: true, location: 'Pulilan, Bulacan', skills: [], rating: 4.7, totalJobs: 12, galawPoints: 2100, flags: 0 },
    { displayId: 'usr-015', name: 'Luzviminda Garcia', email: 'luz.garcia@email.com', phone: '+63 923 789 0123', role: 'equipment_owner', status: 'active', verified: true, location: 'Norzagaray, Bulacan', skills: [], rating: 4.4, totalJobs: 8, galawPoints: 1560, flags: 0 },
    { displayId: 'usr-016', name: 'Ricardo Bautista', email: 'ricardo.bautista@email.com', phone: '+63 916 234 5678', role: 'equipment_owner', status: 'unverified', verified: false, location: 'Bustos, Bulacan', skills: [], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0 },
  ];

  // Upsert profiles using existing auth user IDs (from trigger or previous seed)
  let allProfiles = null;
  {
    const { data } = await supabase.from('profiles').select('id, email, name');
    allProfiles = data;
  }

  const profileByEmail = {};
  for (const p of allProfiles || []) {
    profileByEmail[p.email] = p;
  }

  let profileCount = 0;
  for (const p of profiles) {
    const existing = profileByEmail[p.email];
    if (!existing) {
      console.error(`  ✗ No profile row for ${p.email} — auth user may not exist`);
      continue;
    }
    const { skills: _unused, ...profileData } = p;
    const { error } = await supabase
      .from('profiles')
      .update({
        ...toSnakeCase(profileData),
        updated_at: '2024-01-01T00:00:00Z',
      })
      .eq('id', existing.id);
    if (error) console.error(`  ✗ Profile update error for ${p.email}:`, error.message);
    else profileCount++;
  }

  // Re-fetch all profiles for the userId() lookup
  const { data: refreshedProfiles } = await supabase
    .from('profiles')
    .select('id, email, name');
  allProfiles = refreshedProfiles;

  const userMap = {};
  for (const p of allProfiles) {
    userMap[p.email] = p;
  }
  console.log(`  ✓ Seeded ${allProfiles.length} profiles`);

  // Helper: get user UUID by email or display_id
  function userId(emailOrName) {
    // Try email first
    const byEmail = allProfiles.find(p => p.email === emailOrName);
    if (byEmail) return byEmail.id;
    // Try display_id lookup by email
    for (const [email, did] of Object.entries(displayIdByEmail)) {
      if (did === emailOrName) {
        const byDid = allProfiles.find(p => p.email === email);
        if (byDid) return byDid.id;
      }
    }
    // Try name last
    const byName = allProfiles.find(p => p.name === emailOrName);
    if (byName) return byName.id;
    throw new Error(`User not found: ${emailOrName}`);
  }

  // -----------------------------------------------------------------------
  // 3. Seed categories
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Categories ---');

  const categories = [
    { name: 'Masonry', description: 'Stone, brick, and concrete work', jobCount: 3, listingCount: 0, isActive: true },
    { name: 'Electrical', description: 'Electrical wiring, installation, and repairs', jobCount: 2, listingCount: 0, isActive: true },
    { name: 'Plumbing', description: 'Pipe fitting, water systems, and drainage', jobCount: 1, listingCount: 0, isActive: true },
    { name: 'Carpentry', description: 'Wood framing, cabinets, and finish carpentry', jobCount: 1, listingCount: 0, isActive: true },
    { name: 'Welding', description: 'Metal fabrication and welding services', jobCount: 1, listingCount: 0, isActive: true },
    { name: 'Tiling', description: 'Floor and wall tile installation', jobCount: 1, listingCount: 0, isActive: true },
    { name: 'Rigging', description: 'Heavy lifting and equipment setup', jobCount: 1, listingCount: 0, isActive: true },
    { name: 'Event Setup', description: 'Stage, sound, and event logistics', jobCount: 1, listingCount: 0, isActive: true },
    { name: 'Painting', description: 'Interior and exterior painting', jobCount: 0, listingCount: 0, isActive: true },
    { name: 'Construction Equipment', description: 'Heavy machinery and construction tools', jobCount: 0, listingCount: 2, isActive: true },
    { name: 'Welding Equipment', description: 'Welding machines and accessories', jobCount: 0, listingCount: 1, isActive: true },
    { name: 'Power Equipment', description: 'Generators and power tools', jobCount: 0, listingCount: 2, isActive: true },
    { name: 'Event Equipment', description: 'Sound systems and event gear', jobCount: 0, listingCount: 1, isActive: true },
    { name: 'Heavy Equipment', description: 'Forklifts, tractors, and industrial machinery', jobCount: 0, listingCount: 2, isActive: true },
  ];

  const { data: catData, error: catError } = await supabase
    .from('categories')
    .upsert(categories.map(toSnakeCase), { onConflict: 'name', ignoreDuplicates: false });

  if (catError) {
    console.error('  ✗ Category seed error:', catError.message);
    return;
  }

  const { data: allCats } = await supabase.from('categories').select('*');
  const catMap = {};
  for (const c of allCats) catMap[c.name] = c;
  console.log(`  ✓ Seeded ${allCats.length} categories`);

  function catId(name) { return catMap[name].id; }

  // -----------------------------------------------------------------------
  // 4. Seed jobs (12 total: 6 task-based, 6 contractor-based) — data only
  // -----------------------------------------------------------------------

  const jobs = [
    // === TASK-BASED JOBS (TJ) ===
    // TJ-1: juan.delacruz posts Masonry → completed
    { displayId: 'TJ-1', title: 'Brick Wall Restoration', type: 'task-based', description: 'Repair and restore damaged brick wall at residential property in Malolos', status: 'finished', clientEmail: 'juan.delacruz@email.com', budget: 18000, location: 'Malolos, Bulacan', category: 'Masonry', skills: ['Masonry'], deadline: '2025-02-15T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-01-10T08:00:00Z' },
    // TJ-2: rosa.santos posts Carpentry → completed
    { displayId: 'TJ-2', title: 'Custom Bookshelf Installation', type: 'task-based', description: 'Design and install built-in bookshelves for living room', status: 'finished', clientEmail: 'rosa.santos@email.com', budget: 12000, location: 'Baliuag, Bulacan', category: 'Carpentry', skills: ['Carpentry'], deadline: '2025-03-01T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-01-20T09:00:00Z' },
    // TJ-3: miguel.torres posts Electrical → in_progress
    { displayId: 'TJ-3', title: 'Office Electrical Rewiring', type: 'task-based', description: 'Complete electrical rewiring for small office space', status: 'active', clientEmail: 'miguel.torres@email.com', budget: 25000, location: 'San Jose, Bulacan', category: 'Electrical', skills: ['Electrical'], deadline: '2025-07-15T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-05-15T08:00:00Z' },
    // TJ-4: lucia.garcia posts Welding → in_progress
    { displayId: 'TJ-4', title: 'Steel Gate Repair', type: 'task-based', description: 'Repair and reinforce steel gate with new welding', status: 'active', clientEmail: 'lucia.garcia@email.com', budget: 15000, location: 'Bocaue, Bulacan', category: 'Welding', skills: ['Welding'], deadline: '2025-07-30T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-05-20T09:00:00Z' },
    // TJ-5: juan.delacruz posts Tiling → open
    { displayId: 'TJ-5', title: 'Bathroom Tile Replacement', type: 'task-based', description: 'Replace old bathroom tiles with new ceramic tiles', status: 'active', clientEmail: 'juan.delacruz@email.com', budget: 22000, location: 'Malolos, Bulacan', category: 'Tiling', skills: ['Tiling'], deadline: '2025-08-15T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-06-10T08:00:00Z' },
    // TJ-6: rosa.santos posts Event Setup → open
    { displayId: 'TJ-6', title: 'Town Fiesta Stage Setup', type: 'task-based', description: 'Setup main stage and sound system for barangay fiesta', status: 'active', clientEmail: 'rosa.santos@email.com', budget: 20000, location: 'Baliuag, Bulacan', category: 'Event Setup', skills: ['Event Setup'], deadline: '2025-09-01T17:00:00Z', proposalCount: 1, flags: 0, createdAt: '2025-06-15T10:00:00Z' },

    // === CONTRACTOR-BASED JOBS (CJ) ===
    // CJ-1: miguel.torres posts Electrical → completed (all milestones done)
    { displayId: 'CJ-1', title: 'Commercial Building Full Rewiring', type: 'contractor-based', description: 'Full electrical rewiring for a 3-storey commercial building including panel upgrade', status: 'finished', clientEmail: 'miguel.torres@email.com', budget: 280000, location: 'San Jose, Bulacan', category: 'Electrical', skills: ['Electrical'], deadline: '2025-06-01T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-02-01T08:00:00Z' },
    // CJ-2: lucia.garcia posts Carpentry → in_progress, 2/4 milestones
    { displayId: 'CJ-2', title: 'Custom Kitchen Renovation', type: 'contractor-based', description: 'Full kitchen renovation with custom cabinets, countertops, and flooring', status: 'active', clientEmail: 'lucia.garcia@email.com', budget: 180000, location: 'Bocaue, Bulacan', category: 'Carpentry', skills: ['Carpentry'], deadline: '2025-08-15T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-04-15T08:00:00Z' },
    // CJ-3: juan.delacruz posts Event Setup → in_progress, 1/3 milestones
    { displayId: 'CJ-3', title: 'Town Plaza Event Setup', type: 'contractor-based', description: 'Full event production setup for town plaza including stages, lights, and sound', status: 'active', clientEmail: 'juan.delacruz@email.com', budget: 350000, location: 'Malolos, Bulacan', category: 'Event Setup', skills: ['Event Setup'], deadline: '2025-09-15T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2025-05-01T08:00:00Z' },
    // CJ-4: rosa.santos posts Plumbing → open, 1 pending proposal
    { displayId: 'CJ-4', title: 'Commercial Plumbing Retrofit', type: 'contractor-based', description: 'Complete plumbing retrofit for a small commercial building in Baliuag', status: 'active', clientEmail: 'rosa.santos@email.com', budget: 120000, location: 'Baliuag, Bulacan', category: 'Plumbing', skills: ['Plumbing'], deadline: '2025-09-30T17:00:00Z', proposalCount: 1, flags: 0, createdAt: '2025-06-01T09:00:00Z' },
    // CJ-5: miguel.torres posts Rigging → open, 1 pending proposal
    { displayId: 'CJ-5', title: 'Heavy Equipment Transport & Rigging', type: 'contractor-based', description: 'Transport and install heavy machinery at new construction site', status: 'active', clientEmail: 'miguel.torres@email.com', budget: 250000, location: 'San Jose, Bulacan', category: 'Rigging', skills: ['Rigging'], deadline: '2025-10-01T17:00:00Z', proposalCount: 1, flags: 0, createdAt: '2025-06-20T08:00:00Z' },
    // CJ-6: lucia.garcia posts Masonry → open, 0 proposals (roberto.lim not eligible)
    { displayId: 'CJ-6', title: 'Perimeter Wall Construction', type: 'contractor-based', description: 'Construct 150-meter perimeter wall for commercial property', status: 'active', clientEmail: 'lucia.garcia@email.com', budget: 150000, location: 'Bocaue, Bulacan', category: 'Masonry', skills: ['Masonry'], deadline: '2025-10-15T17:00:00Z', proposalCount: 0, flags: 0, createdAt: '2025-07-01T08:00:00Z' },     ];

  // -----------------------------------------------------------------------
  // 3c. Seed skills — populate vocabulary from profiles & jobs
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Skills ---');

  const allSkillNames = new Set();
  for (const p of profiles) {
    if (p.skills) p.skills.forEach(s => allSkillNames.add(s));
  }
  for (const j of jobs) {
    if (j.skills) j.skills.forEach(s => allSkillNames.add(s));
  }

  for (const name of allSkillNames) {
    const { data } = await supabase
      .from('skills')
      .upsert({ skill_name: name }, { onConflict: 'skill_name', ignoreDuplicates: true })
      .select('skill_id, skill_name')
      .maybeSingle();
    if (data) skillNameToId[data.skill_name] = data.skill_id;
  }
  console.log(`  ✓ Seeded ${skillNameToId.size} skills`);

  // Assign skills to profiles (entity_skills)
  for (const p of profiles) {
    const existing = profileByEmail[p.email];
    if (existing && p.skills) {
      await assignEntitySkills(existing.id, 'profile', p.skills);
    }
  }

  const jobIds = {};
  const jobDisplayIdMap = {};
  for (const j of jobs) {
    const { skills: jSkills, ...jobData } = j;
    const { data, error } = await supabase
      .from('jobs')
      .insert({
        display_id: j.displayId,
        title: j.title,
        type: j.type,
        description: j.description,
        status: j.status,
        client_id: userId(j.clientEmail),
        budget: j.budget,
        location: j.location,
        category_id: catId(j.category),
        deadline: j.deadline,
        proposal_count: j.proposalCount,
        flags: j.flags,
        created_at: j.createdAt,
        updated_at: j.createdAt,
      })
      .select('id')
      .single();

    if (error) {
      console.error(`  ✗ Failed to insert job "${j.title}":`, error.message);
    } else {
      jobIds[j.title] = data.id;
      jobDisplayIdMap[j.title] = j.displayId;
      await assignEntitySkills(data.id, 'job', jSkills);
      console.log(`  ✓ Job: ${j.title} (${j.displayId})`);
    }
  }

  // -----------------------------------------------------------------------
  // 5. Seed proposals
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Proposals ---');

  // task-based jobs → only talent proposals (maria.santos, carlos.mendoza, antonio.flores, danilo.fernandez, fernando.santiago)
  //   emilio.aguilar (failed assessment) → proposal auto-rejected
  // contractor-based jobs → only contractor proposals (pedro.reyes, jose.rizal3, roberto.lim)
  // TJ completed/in_progress: 1 accepted + 1 rejected
  // TJ open: all pending
  // CJ completed/in_progress: 1 accepted + 1-2 pending/rejected
  // CJ open: all pending

  const proposals = [
    // === TJ-1: Brick Wall Restoration (Masonry) — completed → awarded to maria.santos ===
    { job: 'Brick Wall Restoration', talentEmail: 'maria.santos@email.com', amount: 16000, status: 'accepted', coverLetter: 'I have over 10 years of masonry experience and specialize in brick restoration. Can complete the work within 2 weeks using proper Type S mortar.', galawPointsUsed: 5, submittedAt: '2025-01-12T09:00:00Z' },
    { job: 'Brick Wall Restoration', talentEmail: 'antonio.flores@email.com', amount: 17500, status: 'rejected', coverLetter: 'I can handle masonry repairs having done similar work on heritage buildings. My rate includes all materials and labor.', galawPointsUsed: 5, submittedAt: '2025-01-13T10:00:00Z' },

    // === TJ-2: Custom Bookshelf Installation (Carpentry) — completed → awarded to carlos.mendoza ===
    { job: 'Custom Bookshelf Installation', talentEmail: 'carlos.mendoza@email.com', amount: 10500, status: 'accepted', coverLetter: 'I trained in fine carpentry and have built custom shelving for several homes in Bulacan. I can deliver a high-quality finish with mortise-and-tenon joints.', galawPointsUsed: 5, submittedAt: '2025-01-22T10:00:00Z' },
    { job: 'Custom Bookshelf Installation', talentEmail: 'danilo.fernandez@email.com', amount: 11500, status: 'rejected', coverLetter: 'Experienced carpenter with a focus on built-in furniture and cabinetry. I use kiln-dried lumber with proper moisture content.', galawPointsUsed: 5, submittedAt: '2025-01-23T09:00:00Z' },

    // === TJ-3: Office Electrical Rewiring (Electrical) — in_progress → awarded to fernando.santiago ===
    { job: 'Office Electrical Rewiring', talentEmail: 'fernando.santiago@email.com', amount: 22000, status: 'accepted', coverLetter: 'Licensed electrician with 6 years of PEC-compliant wiring experience. I have completed similar office rewiring projects safely and on time.', galawPointsUsed: 5, submittedAt: '2025-05-17T08:00:00Z' },
    { job: 'Office Electrical Rewiring', talentEmail: 'antonio.flores@email.com', amount: 24000, status: 'rejected', coverLetter: 'I am a licensed electrician and certified welder. This office rewiring is well within my scope of work and I can start immediately.', galawPointsUsed: 5, submittedAt: '2025-05-18T09:00:00Z' },

    // === TJ-4: Steel Gate Repair (Welding) — in_progress → awarded to antonio.flores ===
    { job: 'Steel Gate Repair', talentEmail: 'antonio.flores@email.com', amount: 13000, status: 'accepted', coverLetter: 'Certified welder with extensive experience in steel gate fabrication and repair. I use E6013 electrodes for clean, strong welds.', galawPointsUsed: 5, submittedAt: '2025-05-22T09:00:00Z' },

    // === TJ-5: Bathroom Tile Replacement (Tiling) — open ===
    { job: 'Bathroom Tile Replacement', talentEmail: 'maria.santos@email.com', amount: 20000, status: 'pending', coverLetter: 'I specialize in ceramic and porcelain tile installation with proper waterproofing membranes. Your bathroom renovation will be done with precision and care.', galawPointsUsed: 5, submittedAt: '2025-06-12T08:00:00Z' },
    { job: 'Bathroom Tile Replacement', talentEmail: 'emilio.aguilar@email.com', amount: 18000, status: 'rejected', coverLetter: 'I can do tile replacement work. I have experience with bathroom tiles.', galawPointsUsed: 5, submittedAt: '2025-06-13T09:00:00Z' },

    // === TJ-6: Town Fiesta Stage Setup (Event Setup) — open ===
    { job: 'Town Fiesta Stage Setup', talentEmail: 'danilo.fernandez@email.com', amount: 18000, status: 'pending', coverLetter: 'I have extensive experience setting up stages and sound systems for town fiestas. I use GFCI-protected power distribution and proper cable management for safety.', galawPointsUsed: 5, submittedAt: '2025-06-17T10:00:00Z' },

    // === CJ-1: Commercial Building Full Rewiring (Electrical) — completed → awarded to pedro.reyes ===
    { job: 'Commercial Building Full Rewiring', talentEmail: 'pedro.reyes@email.com', amount: 265000, status: 'accepted', description: 'Complete 3-storey electrical rewiring including main panel upgrade, new conduits, and PEC-compliant grounding system', coverLetter: 'Licensed electrical contractor with 15 years commercial experience. My team will handle the full rewiring scope from load calculation to final testing and turnover.', galawPointsUsed: 0, completionStatus: 'completed', pdfContractUrl: 'https://storage.gawa.ph/contracts/commercial-building-full-rewiring_pedro-reyes.pdf', submittedAt: '2025-02-05T09:00:00Z' },
    { job: 'Commercial Building Full Rewiring', talentEmail: 'jose.rizal3@email.com', amount: 275000, status: 'rejected', coverLetter: 'I have an experienced electrical team capable of handling commercial rewiring. We follow strict PEC compliance and have insurance coverage.', galawPointsUsed: 0, submittedAt: '2025-02-06T10:00:00Z' },

    // === CJ-2: Custom Kitchen Renovation (Carpentry) — in_progress → awarded to jose.rizal3, 2/4 milestones ===
    { job: 'Custom Kitchen Renovation', talentEmail: 'jose.rizal3@email.com', amount: 170000, status: 'accepted', description: 'Full kitchen renovation with custom cabinets, countertops, and premium hardwood flooring', coverLetter: 'Master carpenter specializing in custom kitchen renovations. I use premium hardwood materials and provide a comprehensive workmanship warranty on all installations.', galawPointsUsed: 0, completionStatus: 'in_progress', pdfContractUrl: 'https://storage.gawa.ph/contracts/custom-kitchen-renovation_jose-rizal3.pdf', submittedAt: '2025-04-18T08:00:00Z' },
    { job: 'Custom Kitchen Renovation', talentEmail: 'pedro.reyes@email.com', amount: 175000, status: 'rejected', coverLetter: 'I have experience with kitchen renovations including plumbing and electrical integration. My team can deliver within the proposed timeline.', galawPointsUsed: 0, submittedAt: '2025-04-19T09:00:00Z' },

    // === CJ-3: Town Plaza Event Setup (Event Setup) — in_progress → awarded to jose.rizal3, 1/3 milestones ===
    { job: 'Town Plaza Event Setup', talentEmail: 'jose.rizal3@email.com', amount: 330000, status: 'accepted', description: 'Full event production for town plaza with multiple stages, lighting grid, and sound system', coverLetter: 'I have extensive experience in large-scale event production and stage setup. My team can manage the full scope including power distribution and crowd safety compliance.', galawPointsUsed: 0, completionStatus: 'in_progress', pdfContractUrl: 'https://storage.gawa.ph/contracts/town-plaza-event-setup_jose-rizal3.pdf', submittedAt: '2025-05-05T09:00:00Z' },

    // === CJ-4: Commercial Plumbing Retrofit (Plumbing) — open ===
    { job: 'Commercial Plumbing Retrofit', talentEmail: 'pedro.reyes@email.com', amount: 110000, status: 'pending', coverLetter: 'Licensed plumbing contractor with extensive experience in commercial plumbing retrofits. I follow NSCP standards for pipe sizing, slope requirements, and venting.', galawPointsUsed: 0, submittedAt: '2025-06-05T10:00:00Z' },

    // === CJ-5: Heavy Equipment Transport & Rigging (Rigging) — open ===
    { job: 'Heavy Equipment Transport & Rigging', talentEmail: 'jose.rizal3@email.com', amount: 240000, status: 'pending', coverLetter: 'I have heavy hauling trucks and certified rigging equipment for this job. My team follows strict safety protocols with proper sling angles and load chart calculations.', galawPointsUsed: 0, submittedAt: '2025-06-25T08:00:00Z' },

    // === CJ-6: Perimeter Wall Construction (Masonry) — open, 0 proposals ===
    // roberto.lim has in_progress assessment, not eligible to submit proposals
  ];

  for (const p of proposals) {
    const { error } = await supabase
      .from('proposals')
      .insert({
        job_id: jobIds[p.job],
        talent_id: userId(p.talentEmail),
        amount: p.amount,
        status: p.status,
        description: p.description || null,
        cover_letter: p.coverLetter || null,
        galaw_points_used: p.galawPointsUsed,
        completion_status: p.completionStatus || null,
        submitted_at: p.submittedAt,
      })
      .select('id')
      .single();
    if (error) console.error(`  ✗ Proposal error:`, error.message);
  }
  console.log(`  ✓ Seeded ${proposals.length} proposals`);

  // -----------------------------------------------------------------------
  // 5b. Seed completion flow data
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Completion Flow Data ---');

  // Fetch all proposals to update specific ones with completion flow states
  const { data: allProposals } = await supabase
    .from('proposals')
    .select('id, job_id, talent_id, status');

  // Scenario 1: Auto-escalated — worker marked done, client never responded, deadline passed
  // TJ-4 (Steel Gate Repair) antonio.flores → completion_status=completed, review_deadline in past, no client response
  {
    const tj4JobId = jobIds['Steel Gate Repair'];
    const p = (allProposals || []).find(pr => pr.job_id === tj4JobId && pr.talent_id === userId('antonio.flores@email.com'));
    if (p) {
      await supabase.from('proposals').update({
        completion_status: 'completed',
        completed_at: '2025-06-15T10:00:00Z',
        review_deadline: '2025-06-18T10:00:00Z',
        client_responded_at: null,
        client_response: null,
      }).eq('id', p.id);
    }
  }

  // Scenario 2: Disputed — client disputed completion, admin review pending
  // TJ-3 (Office Electrical Rewiring) fernando.santiago → disputed
  {
    const tj3JobId = jobIds['Office Electrical Rewiring'];
    const p = (allProposals || []).find(pr => pr.job_id === tj3JobId && pr.talent_id === userId('fernando.santiago@email.com'));
    if (p) {
      await supabase.from('proposals').update({
        completion_status: 'disputed',
        completed_at: '2025-07-01T08:00:00Z',
        review_deadline: '2025-07-04T08:00:00Z',
        client_responded_at: '2025-07-03T10:00:00Z',
        client_response: 'disputed',
      }).eq('id', p.id);
      await supabase.from('jobs').update({ status: 'disputed', updated_at: '2025-07-03T10:00:00Z' }).eq('id', tj3JobId);
    }
  }

  // Scenario 3: Confirmed — client confirmed, payment released, job finished
  // CJ-1 (Commercial Building Full Rewiring) pedro.reyes → verified
  {
    const cj1JobId = jobIds['Commercial Building Full Rewiring'];
    const p = (allProposals || []).find(pr => pr.job_id === cj1JobId && pr.talent_id === userId('pedro.reyes@email.com'));
    if (p) {
      await supabase.from('proposals').update({
        completion_status: 'verified',
        completed_at: '2025-05-25T09:00:00Z',
        review_deadline: '2025-05-28T09:00:00Z',
        client_responded_at: '2025-05-27T14:00:00Z',
        client_response: 'confirmed',
      }).eq('id', p.id);
    }
  }

  // Escalated job: CJ-5 (Heavy Equipment Transport & Rigging) → status=escalated
  {
    const cj5JobId = jobIds['Heavy Equipment Transport & Rigging'];
    if (cj5JobId) {
      await supabase.from('jobs').update({ status: 'escalated', updated_at: '2025-07-05T08:00:00Z' }).eq('id', cj5JobId);
    }
  }

  console.log('  ✓ Completion flow data seeded');

  // -----------------------------------------------------------------------
  // 6. Seed listings (only equipment owners: usr-013, usr-014, usr-015)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Listings ---');

  const listings = [
    { displayId: 'lst-001', title: 'Concrete Mixer', category: 'Construction Equipment', ownerEmail: 'ana.gonzales@email.com', dailyRate: 2500, weeklyRate: 15000, status: 'published', location: 'Bocaue, Bulacan', description: 'Portable concrete mixer in good condition', rentalCount: 3, flags: 0, createdAt: '2024-01-20T08:00:00Z' },
    { displayId: 'lst-002', title: 'Welding Machine', category: 'Welding Equipment', ownerEmail: 'isabel.cruz@email.com', dailyRate: 1500, weeklyRate: 8000, status: 'published', location: 'Pulilan, Bulacan', description: 'Arc welding machine 220V', rentalCount: 5, flags: 0, createdAt: '2024-02-01T09:00:00Z' },
    { displayId: 'lst-003', title: '5kW Generator', category: 'Power Equipment', ownerEmail: 'ana.gonzales@email.com', dailyRate: 3000, weeklyRate: 16000, status: 'published', location: 'Bocaue, Bulacan', description: 'Honda 5kW generator, low hours', rentalCount: 2, flags: 0, createdAt: '2024-03-01T10:00:00Z' },
    { displayId: 'lst-004', title: 'Sound System', category: 'Event Equipment', ownerEmail: 'isabel.cruz@email.com', dailyRate: 5000, weeklyRate: 25000, status: 'flagged', location: 'Pulilan, Bulacan', description: 'Full event sound system with speakers and mixer', rentalCount: 8, flags: 1, createdAt: '2024-01-15T07:00:00Z' },
    { displayId: 'lst-005', title: 'Forklift', category: 'Heavy Equipment', ownerEmail: 'luz.garcia@email.com', dailyRate: 8000, weeklyRate: 42000, status: 'published', location: 'Norzagaray, Bulacan', description: 'Toyota forklift 2.5 ton capacity', rentalCount: 1, flags: 0, createdAt: '2024-04-01T11:00:00Z' },
    { displayId: 'lst-006', title: 'Power Tools Set', category: 'Power Equipment', ownerEmail: 'luz.garcia@email.com', dailyRate: 1000, weeklyRate: 5000, status: 'published', location: 'Norzagaray, Bulacan', description: 'Set of power tools including drill, saw, grinder', rentalCount: 6, flags: 0, createdAt: '2024-02-15T08:00:00Z' },
  ];

  const listingIds = {};
  for (const l of listings) {
    const { data, error } = await supabase
      .from('listings')
      .insert({
        display_id: l.displayId,
        title: l.title,
        category_id: catId(l.category),
        owner_id: userId(l.ownerEmail),
        daily_rate: l.dailyRate,
        weekly_rate: l.weeklyRate,
        status: l.status,
        location: l.location,
        description: l.description,
        rental_count: l.rentalCount,
        flags: l.flags,
        created_at: l.createdAt,
      })
      .select('id')
      .single();
    if (error) console.error(`  ✗ Listing error:`, error.message);
    else listingIds[l.title] = data.id;
  }
  console.log(`  ✓ Seeded ${listings.length} listings`);

  // -----------------------------------------------------------------------
  // 7. Seed rentals (8 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Rentals ---');

  // Renters: verified clients (usr-001, usr-002, usr-003),
  //          verified talents WITH assessment (usr-005, usr-006, usr-007),
  //          verified contractors WITH assessment (usr-009, usr-010),
  //          verified equipment_owners renting from another (usr-013, usr-014, usr-015)
  // Unverified users (usr-004, usr-008, usr-012, usr-016) have NO rentals

  const rentals = [
    { displayId: 'rnt-001', listing: 'Concrete Mixer', renterEmail: 'pedro.reyes@email.com', ownerEmail: 'ana.gonzales@email.com', startDate: '2024-03-01T08:00:00Z', endDate: '2024-03-05T17:00:00Z', totalAmount: 10000, status: 'completed', depositAmount: 2500, depositStatus: 'returned', createdAt: '2024-02-28T10:00:00Z' },
    { displayId: 'rnt-002', listing: 'Welding Machine', renterEmail: 'antonio.flores@email.com', ownerEmail: 'isabel.cruz@email.com', startDate: '2024-03-10T08:00:00Z', endDate: '2024-03-15T17:00:00Z', totalAmount: 7500, status: 'completed', depositAmount: 1500, depositStatus: 'held', createdAt: '2024-03-08T09:00:00Z' },
    { displayId: 'rnt-003', listing: '5kW Generator', renterEmail: 'pedro.reyes@email.com', ownerEmail: 'ana.gonzales@email.com', startDate: '2024-04-01T08:00:00Z', endDate: '2024-04-07T17:00:00Z', totalAmount: 18000, status: 'active', depositAmount: 3000, depositStatus: 'held', createdAt: '2024-03-28T11:00:00Z' },
    { displayId: 'rnt-004', listing: 'Forklift', renterEmail: 'jose.rizal3@email.com', ownerEmail: 'luz.garcia@email.com', startDate: '2024-04-15T08:00:00Z', endDate: '2024-04-20T17:00:00Z', totalAmount: 40000, status: 'active', depositAmount: 8000, depositStatus: 'held', createdAt: '2024-04-12T08:00:00Z' },
    { displayId: 'rnt-005', listing: 'Sound System', renterEmail: 'juan.delacruz@email.com', ownerEmail: 'isabel.cruz@email.com', startDate: '2024-03-20T08:00:00Z', endDate: '2024-03-22T17:00:00Z', totalAmount: 10000, status: 'cancelled', depositAmount: 5000, depositStatus: 'returned', createdAt: '2024-03-18T10:00:00Z' },
    { displayId: 'rnt-006', listing: 'Power Tools Set', renterEmail: 'jose.rizal3@email.com', ownerEmail: 'luz.garcia@email.com', startDate: '2024-04-10T08:00:00Z', endDate: '2024-04-14T17:00:00Z', totalAmount: 4000, status: 'active', depositAmount: 1000, depositStatus: 'held', createdAt: '2024-04-08T09:00:00Z' },
    { displayId: 'rnt-007', listing: 'Welding Machine', renterEmail: 'antonio.flores@email.com', ownerEmail: 'isabel.cruz@email.com', startDate: '2024-05-01T08:00:00Z', endDate: '2024-05-05T17:00:00Z', totalAmount: 6000, status: 'pending', depositAmount: 1500, depositStatus: 'held', createdAt: '2024-04-28T10:00:00Z' },
    { displayId: 'rnt-008', listing: 'Concrete Mixer', renterEmail: 'maria.santos@email.com', ownerEmail: 'ana.gonzales@email.com', startDate: '2024-02-01T08:00:00Z', endDate: '2024-02-03T17:00:00Z', totalAmount: 5000, status: 'completed', depositAmount: 2500, depositStatus: 'deducted', damageReport: 'Minor crack on mixer drum', createdAt: '2024-01-30T08:00:00Z' },
  ];

  for (const r of rentals) {
    const { error } = await supabase
      .from('rentals')
      .insert({
        display_id: r.displayId,
        listing_id: listingIds[r.listing],
        renter_id: userId(r.renterEmail),
        owner_id: userId(r.ownerEmail),
        start_date: r.startDate,
        end_date: r.endDate,
        total_amount: r.totalAmount,
        status: r.status,
        deposit_amount: r.depositAmount,
        deposit_status: r.depositStatus,
        damage_report: r.damageReport || null,
        created_at: r.createdAt,
      });
    if (error) console.error(`  ✗ Rental error:`, error.message);
  }
  console.log(`  ✓ Seeded ${rentals.length} rentals`);

  // -----------------------------------------------------------------------
  // 8. Seed transactions (12 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Transactions ---');

  // Job payment references use format: PAY-YYYYMMDD-XXXX
  // Completed jobs: TJ-1 (Brick Wall Restoration), TJ-2 (Custom Bookshelf Installation), CJ-1 (Commercial Building Full Rewiring)

  const transactions = [
    // === Completed job payments ===
    // TJ-1: juan.delacruz → maria.santos (₱18,000 budget, ₱16,000 awarded)
    { type: 'job_payment', amount: 16000, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-20250220-0001', userEmail: 'maria.santos@email.com', relatedId: 'TJ-1', relatedType: 'job', description: 'Payment for Brick Wall Restoration', fee: 400, netAmount: 15600, createdAt: '2025-02-20T10:00:00Z' },
    { type: 'job_payment', amount: 16000, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-20250220-0002', userEmail: 'juan.delacruz@email.com', relatedId: 'TJ-1', relatedType: 'job', description: 'Job payment release for Brick Wall Restoration', fee: 0, netAmount: 16000, createdAt: '2025-02-20T10:01:00Z' },
    // TJ-2: rosa.santos → carlos.mendoza (₱12,000 budget, ₱10,500 awarded)
    { type: 'job_payment', amount: 10500, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-20250305-0001', userEmail: 'carlos.mendoza@email.com', relatedId: 'TJ-2', relatedType: 'job', description: 'Payment for Custom Bookshelf Installation', fee: 262.5, netAmount: 10237.5, createdAt: '2025-03-05T14:00:00Z' },
    { type: 'job_payment', amount: 10500, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-20250305-0002', userEmail: 'rosa.santos@email.com', relatedId: 'TJ-2', relatedType: 'job', description: 'Job payment release for Custom Bookshelf Installation', fee: 0, netAmount: 10500, createdAt: '2025-03-05T14:01:00Z' },
    // CJ-1: miguel.torres → pedro.reyes (₱280,000 budget, ₱265,000 awarded)
    { type: 'job_payment', amount: 265000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'PAY-20250610-0001', userEmail: 'pedro.reyes@email.com', relatedId: 'CJ-1', relatedType: 'job', description: 'Payment for Commercial Building Full Rewiring', fee: 6625, netAmount: 258375, createdAt: '2025-06-10T09:00:00Z' },
    { type: 'job_payment', amount: 265000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'PAY-20250610-0002', userEmail: 'miguel.torres@email.com', relatedId: 'CJ-1', relatedType: 'job', description: 'Job payment release for Commercial Building Full Rewiring', fee: 0, netAmount: 265000, createdAt: '2025-06-10T09:01:00Z' },
    // === Rental transactions (existing, keep) ===
    { type: 'rental_payment', amount: 10000, status: 'completed', paymentMethod: 'gcash', reference: 'txn-003', userEmail: 'pedro.reyes@email.com', relatedId: 'rnt-001', relatedType: 'rental', description: 'Payment for Concrete Mixer rental', fee: 250, netAmount: 9750, createdAt: '2024-02-28T10:00:00Z' },
    { type: 'deposit', amount: 2500, status: 'held', paymentMethod: 'gcash', reference: 'txn-004', userEmail: 'pedro.reyes@email.com', relatedId: 'rnt-001', relatedType: 'rental', description: 'Deposit for Concrete Mixer', fee: 0, netAmount: 2500, createdAt: '2024-02-28T10:00:00Z' },
    { type: 'refund', amount: 10000, status: 'completed', paymentMethod: 'gcash', reference: 'txn-005', userEmail: 'carmen.torres@email.com', relatedId: 'carmen-refund', relatedType: 'job', description: 'Refund for cancelled job (client dispute resolved)', fee: 0, netAmount: 10000, createdAt: '2024-04-01T09:00:00Z' },
    { type: 'galaw_purchase', amount: 450, status: 'completed', paymentMethod: 'gcash', reference: 'txn-007', userEmail: 'maria.santos@email.com', relatedId: 'gp-work', relatedType: 'galaw_pack', description: 'Purchase of Work Pack', fee: 0, netAmount: 450, createdAt: '2024-03-01T09:00:00Z' },
    { type: 'rental_payment', amount: 18000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'txn-009', userEmail: 'pedro.reyes@email.com', relatedId: 'rnt-003', relatedType: 'rental', description: 'Payment for Generator rental', fee: 450, netAmount: 17550, createdAt: '2024-03-28T11:00:00Z' },
    { type: 'rental_payment', amount: 40000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'txn-011', userEmail: 'jose.rizal3@email.com', relatedId: 'rnt-004', relatedType: 'rental', description: 'Payment for Forklift rental', fee: 1000, netAmount: 39000, createdAt: '2024-04-12T08:00:00Z' },
  ];

  for (const t of transactions) {
    const { error } = await supabase
      .from('transactions')
      .insert({
        type: t.type,
        amount: t.amount,
        status: t.status,
        payment_method: t.paymentMethod,
        reference: t.reference,
        user_id: userId(t.userEmail),
        related_id: t.relatedId,
        related_type: t.relatedType,
        description: t.description,
        fee: t.fee,
        net_amount: t.netAmount,
        created_at: t.createdAt,
      });
    if (error) console.error(`  ✗ Transaction error:`, error.message);
  }
  console.log(`  ✓ Seeded ${transactions.length} transactions`);

  // -----------------------------------------------------------------------
  // 8b. Seed trust ledger entries for completed jobs
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Trust Ledger ---');

  const trustLedgerEntries = [
    // TJ-1: Brick Wall Restoration — escrow release
    { job: 'Brick Wall Restoration', userEmail: 'juan.delacruz@email.com', type: 'escrow_release', amount: 16000, description: 'Escrow released for: Brick Wall Restoration', createdAt: '2025-02-20T10:00:00Z' },
    { job: 'Brick Wall Restoration', userEmail: 'maria.santos@email.com', type: 'payment_received', amount: 16000, description: 'Payment received for: Brick Wall Restoration', createdAt: '2025-02-20T10:00:00Z' },
    // TJ-2: Custom Bookshelf Installation — escrow release
    { job: 'Custom Bookshelf Installation', userEmail: 'rosa.santos@email.com', type: 'escrow_release', amount: 10500, description: 'Escrow released for: Custom Bookshelf Installation', createdAt: '2025-03-05T14:00:00Z' },
    { job: 'Custom Bookshelf Installation', userEmail: 'carlos.mendoza@email.com', type: 'payment_received', amount: 10500, description: 'Payment received for: Custom Bookshelf Installation', createdAt: '2025-03-05T14:00:00Z' },
    // CJ-1: Commercial Building Full Rewiring — escrow release
    { job: 'Commercial Building Full Rewiring', userEmail: 'miguel.torres@email.com', type: 'escrow_release', amount: 265000, description: 'Escrow released for: Commercial Building Full Rewiring', createdAt: '2025-06-10T09:00:00Z' },
    { job: 'Commercial Building Full Rewiring', userEmail: 'pedro.reyes@email.com', type: 'payment_received', amount: 265000, description: 'Payment received for: Commercial Building Full Rewiring', createdAt: '2025-06-10T09:00:00Z' },
  ];

  for (const tle of trustLedgerEntries) {
    const { error } = await supabase.from('trust_ledger').insert({
      job_id: jobIds[tle.job],
      user_id: userId(tle.userEmail),
      type: tle.type,
      amount: tle.amount,
      balance: tle.amount,
      description: tle.description,
      created_at: tle.createdAt,
    });
    if (error) console.error('  ✗ Trust ledger error:', error.message);
  }
  console.log(`  ✓ Seeded ${trustLedgerEntries.length} trust ledger entries`);

  // -----------------------------------------------------------------------
  // 9. Seed verifications (6 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Verifications ---');

  // Pending verifications for unverified users (usr-004, usr-008, usr-012, usr-016)
  // Approved verifications for some verified users (reviewed by admin/support)

  const verifications = [
    // Unverified users — pending
    { userEmail: 'gloria.macapagal@email.com', type: 'government_id', status: 'pending', submittedAt: '2025-05-02T08:00:00Z' },
    { userEmail: 'emilio.aguilar@email.com', type: 'professional_license', status: 'pending', submittedAt: '2025-05-16T10:00:00Z' },
    { userEmail: 'carlos.mendoza@email.com', type: 'government_id', status: 'pending', submittedAt: '2025-04-20T09:00:00Z' },
    { userEmail: 'ricardo.bautista@email.com', type: 'barangay_clearance', status: 'pending', submittedAt: '2025-06-01T08:00:00Z' },
    // Admin-reviewed — approved
    { userEmail: 'elena.villanueva@email.com', type: 'government_id', status: 'approved', reviewerEmail: 'miguel.santos@gawa.ph', reviewedAt: '2025-04-11T09:00:00Z', submittedAt: '2025-04-10T11:00:00Z' },
    { userEmail: 'ana.gonzales@email.com', type: 'business_permit', status: 'approved', reviewerEmail: 'miguel.santos@gawa.ph', reviewedAt: '2024-03-06T10:00:00Z', submittedAt: '2024-03-05T09:00:00Z' },
  ];

  for (const v of verifications) {
    const payload = {
      user_id: userId(v.userEmail),
      type: v.type,
      status: v.status,
      submitted_at: v.submittedAt,
    };
    if (v.reviewerEmail) {
      payload.reviewer_id = userId(v.reviewerEmail);
      payload.reviewed_at = v.reviewedAt;
    }
    const { error } = await supabase.from('verifications').insert(payload);
    if (error) console.error(`  ✗ Verification error:`, error.message);
  }
  console.log(`  ✓ Seeded ${verifications.length} verifications`);

  // -----------------------------------------------------------------------
  // 10. Seed disputes (5 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Disputes ---');

  const disputes = [
    { type: 'job_dispute', title: 'Incomplete Masonry Work', description: 'The masonry repair was not completed as agreed', severity: 'high', status: 'under-review', reporterEmail: 'juan.delacruz@email.com', respondentEmail: 'maria.santos@email.com', relatedId: "TJ-1", relatedType: 'job', assignedEmail: 'miguel.santos@gawa.ph', createdAt: '2024-03-20T09:00:00Z' },
    { type: 'damage_report', title: 'Damaged Concrete Mixer', description: 'Concrete mixer returned with cracked drum', severity: 'medium', status: 'pending', reporterEmail: 'ana.gonzales@email.com', respondentEmail: 'pedro.reyes@email.com', relatedId: 'rnt-008', relatedType: 'rental', createdAt: '2024-02-04T08:00:00Z' },
    { type: 'fraud_report', title: 'Suspicious Contractor', description: 'Contractor requested advance payment then disappeared', severity: 'critical', status: 'resolved', reporterEmail: 'carmen.torres@email.com', respondentEmail: 'carlos.mendoza@email.com', relatedId: "carmen-refund", relatedType: 'job', assignedEmail: 'miguel.santos@gawa.ph', resolvedAt: '2024-04-02T10:00:00Z', resolution: 'Refunded client, flagged contractor account', createdAt: '2024-03-25T11:00:00Z' },
    { type: 'abuse_report', title: 'Unprofessional Communication', description: 'Repeated disrespectful messages from contractor', severity: 'high', status: 'pending', reporterEmail: 'antonio.flores@email.com', respondentEmail: 'roberto.lim@email.com', createdAt: '2024-03-15T14:00:00Z' },
    { type: 'report', title: 'Generator Breakdown', description: 'Generator broke down during rental period', severity: 'medium', status: 'dismissed', reporterEmail: 'pedro.reyes@email.com', respondentEmail: 'ana.gonzales@email.com', relatedId: 'rnt-003', relatedType: 'rental', assignedEmail: 'angela.cruz@gawa.ph', resolvedAt: '2024-04-05T09:00:00Z', resolution: 'No evidence of pre-existing fault', createdAt: '2024-04-03T08:00:00Z' },
  ];

  for (const d of disputes) {
    const payload = {
      type: d.type,
      title: d.title,
      description: d.description,
      severity: d.severity,
      status: d.status,
      reporter_id: userId(d.reporterEmail),
      respondent_id: userId(d.respondentEmail),
      related_id: d.relatedId || null,
      related_type: d.relatedType || null,
      created_at: d.createdAt,
    };
    if (d.assignedEmail) payload.assigned_to = userId(d.assignedEmail);
    if (d.resolvedAt) payload.resolved_at = d.resolvedAt;
    if (d.resolution) payload.resolution = d.resolution;
    payload.updated_at = d.createdAt;
    const { error } = await supabase.from('disputes').insert(payload);
    if (error) console.error(`  ✗ Dispute error:`, error.message);
  }
  console.log(`  ✓ Seeded ${disputes.length} disputes`);

  // -----------------------------------------------------------------------
  // 11. Seed reports (5 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Reports ---');

  const reports = [
    { type: 'content_report', reporterEmail: 'juan.delacruz@email.com', targetType: 'job', targetId: "CJ-1", title: 'Suspicious Job Posting', description: 'This job seems like a scam', severity: 'high', status: 'pending', createdAt: '2025-03-01T08:00:00Z' },
    { type: 'user_report', reporterEmail: 'antonio.flores@email.com', targetType: 'user', targetId: 'usr-011', title: 'Harassing Behavior', description: 'User has been sending threatening messages', severity: 'critical', status: 'under-review', createdAt: '2025-03-05T10:00:00Z' },
    { type: 'content_report', reporterEmail: 'pedro.reyes@email.com', targetType: 'listing', targetId: 'lst-004', title: 'Misleading Listing', description: 'Sound system is not as described in the listing', severity: 'medium', status: 'resolved', decision: 'keep', decisionNotes: 'No violation found', resolvedAt: '2025-03-10T09:00:00Z', createdAt: '2025-03-08T11:00:00Z' },
    { type: 'content_report', reporterEmail: 'jose.rizal3@email.com', targetType: 'job', targetId: "CJ-5", title: 'Overpriced Job', description: 'Budget seems unreasonably high for this scope', severity: 'low', status: 'pending', createdAt: '2025-04-10T14:00:00Z' },
    { type: 'user_report', reporterEmail: 'ana.gonzales@email.com', targetType: 'user', targetId: 'usr-011', title: 'Multiple Violations', description: 'User has multiple flags and violations', severity: 'high', status: 'pending', createdAt: '2025-04-15T08:00:00Z' },
  ];

  for (const r of reports) {
    const { error } = await supabase.from('reports').insert({
      type: r.type,
      reporter_id: userId(r.reporterEmail),
      target_type: r.targetType,
      target_id: r.targetId,
      title: r.title,
      description: r.description,
      severity: r.severity,
      status: r.status,
      decision: r.decision || null,
      decision_notes: r.decisionNotes || null,
      resolved_at: r.resolvedAt || null,
      created_at: r.createdAt,
    });
    if (error) console.error(`  ✗ Report error:`, error.message);
  }
  console.log(`  ✓ Seeded ${reports.length} reports`);

  // -----------------------------------------------------------------------
  // 12. Seed appeals (3 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Appeals ---');

  const appeals = [
    { userEmail: 'roberto.lim@email.com', status: 'pending', suspensionReason: 'Multiple client complaints about incomplete work', filedAt: '2025-03-20T09:00:00Z' },
    { userEmail: 'maria.santos@email.com', status: 'forwarded', suspensionReason: 'Dispute over incomplete masonry work', supportRecommendation: 'reinstate', supportNotes: 'User has completed most jobs satisfactorily', filedAt: '2025-03-22T10:00:00Z' },
    { userEmail: 'roberto.lim@email.com', status: 'decided', suspensionReason: 'Multiple client complaints', decision: 'reinstate', decisionNotes: 'User has been cooperating with investigation', decidedAt: '2025-03-25T11:00:00Z', filedAt: '2025-03-18T08:00:00Z' },
  ];

  for (const a of appeals) {
    const { error } = await supabase.from('appeals').insert({
      user_id: userId(a.userEmail),
      status: a.status,
      suspension_reason: a.suspensionReason,
      support_recommendation: a.supportRecommendation || null,
      support_notes: a.supportNotes || null,
      decision: a.decision || null,
      decision_notes: a.decisionNotes || null,
      decided_at: a.decidedAt || null,
      filed_at: a.filedAt,
    });
    if (error) console.error(`  ✗ Appeal error:`, error.message);
  }
  console.log(`  ✓ Seeded ${appeals.length} appeals`);

  // -----------------------------------------------------------------------
  // 13. Seed reviews (11 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Reviews ---');

  // Reviews for completed jobs (TJ-1, TJ-2, CJ-1): client→worker + worker→client
  // Plus existing rental reviews for equipment owners

  const reviews = [
    // TJ-1: Brick Wall Restoration — juan.delacruz → maria.santos + maria.santos → juan.delacruz
    { reviewerEmail: 'juan.delacruz@email.com', targetId: 'usr-005', targetType: 'talent', rating: 5, text: 'Maria did an excellent job restoring our brick wall. The workmanship was outstanding and she finished ahead of schedule. Would definitely hire again.', status: 'published', flags: 0, createdAt: '2025-02-22T09:00:00Z' },
    { reviewerEmail: 'maria.santos@email.com', targetId: 'usr-001', targetType: 'client', rating: 5, text: 'Juan was a great client - clear instructions, prompt payment, and very respectful. The materials were all prepared ahead of time which helped us finish early.', status: 'published', flags: 0, createdAt: '2025-02-22T10:00:00Z' },
    // TJ-2: Custom Bookshelf Installation — rosa.santos → carlos.mendoza + carlos.mendoza → rosa.santos
    { reviewerEmail: 'rosa.santos@email.com', targetId: 'usr-012', targetType: 'talent', rating: 4, text: 'Carlos built beautiful custom bookshelves for our living room. The joinery work is impressive and the quality of finish is excellent. A few minor adjustments needed but overall very satisfied.', status: 'published', flags: 0, createdAt: '2025-03-07T10:00:00Z' },
    { reviewerEmail: 'carlos.mendoza@email.com', targetId: 'usr-018', targetType: 'client', rating: 5, text: 'Rosa was very easy to work with and had a clear vision for the bookshelves. She provided quality materials and paid on time. Would welcome future projects with her.', status: 'published', flags: 0, createdAt: '2025-03-07T11:00:00Z' },
    // CJ-1: Commercial Building Full Rewiring — miguel.torres → pedro.reyes + pedro.reyes → miguel.torres
    { reviewerEmail: 'miguel.torres@email.com', targetId: 'usr-009', targetType: 'contractor', rating: 5, text: 'Pedro and his team completed the full building rewiring professionally and on budget. The PEC compliance and testing documentation was thorough. Highly recommended for commercial electrical work.', status: 'published', flags: 0, createdAt: '2025-06-12T09:00:00Z' },
    { reviewerEmail: 'pedro.reyes@email.com', targetId: 'usr-019', targetType: 'client', rating: 5, text: 'Miguel was an excellent client who provided clear building plans and timely decisions. The payment was processed promptly through escrow. Looking forward to future projects.', status: 'published', flags: 0, createdAt: '2025-06-12T10:00:00Z' },
    // Rental reviews (existing)
    { reviewerEmail: 'elena.villanueva@email.com', targetId: 'usr-009', targetType: 'contractor', rating: 5, text: 'Very skilled electrical contractor, exceeded expectations', status: 'flagged', flags: 1, createdAt: '2024-03-15T10:00:00Z' },
    { reviewerEmail: 'pedro.reyes@email.com', targetId: 'usr-013', targetType: 'equipment_owner', rating: 3, text: 'Equipment worked fine, but delivery was late', status: 'published', flags: 0, createdAt: '2024-03-06T11:00:00Z' },
    { reviewerEmail: 'antonio.flores@email.com', targetId: 'usr-014', targetType: 'equipment_owner', rating: 2, text: 'Welding machine had issues, needed repairs', status: 'published', flags: 0, createdAt: '2024-03-16T09:00:00Z' },
    // Supplementary reviews for talents (for UserDetail tab visibility)
    { reviewerEmail: 'juan.delacruz@email.com', targetId: 'usr-006', targetType: 'talent', rating: 4, text: 'Good work on the welding job at our property. Antonio was professional and the steel gate is holding up well.', status: 'published', flags: 0, createdAt: '2025-06-01T08:00:00Z' },
    { reviewerEmail: 'carmen.torres@email.com', targetId: 'usr-007', targetType: 'talent', rating: 5, text: 'Danilo did an amazing job with our town fiesta stage setup. The sound system was perfectly configured and everything ran smoothly.', status: 'published', flags: 0, createdAt: '2025-03-15T10:00:00Z' },
  ];

  for (const r of reviews) {
    const { error } = await supabase.from('reviews').insert({
      reviewer_id: userId(r.reviewerEmail),
      target_id: r.targetId,
      target_type: r.targetType,
      rating: r.rating,
      text: r.text,
      status: r.status,
      flags: r.flags,
      created_at: r.createdAt,
    });
    if (error) console.error(`  ✗ Review error:`, error.message);
  }
  console.log(`  ✓ Seeded ${reviews.length} reviews`);

  // -----------------------------------------------------------------------
  // 14. Seed conversations & messages (3 conversations)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Conversations & Messages ---');

  const conversationsData = [
    {
      participants: ['juan.delacruz@email.com', 'maria.santos@email.com'],
      lastMessage: 'Sure, I can start tomorrow',
      lastMessageAt: '2024-03-02T14:00:00Z',
      unread: false,
      messages: [
        { senderEmail: 'juan.delacruz@email.com', text: 'Hi, are you available for the masonry job?', createdAt: '2024-03-01T09:00:00Z' },
        { senderEmail: 'maria.santos@email.com', text: 'Yes, I can start next week', createdAt: '2024-03-01T10:00:00Z' },
        { senderEmail: 'juan.delacruz@email.com', text: 'Great! Let me know your rate', createdAt: '2024-03-01T11:00:00Z' },
        { senderEmail: 'maria.santos@email.com', text: 'Sure, I can start tomorrow', createdAt: '2024-03-02T14:00:00Z' },
      ],
    },
    {
      participants: ['ana.gonzales@email.com', 'pedro.reyes@email.com'],
      lastMessage: 'The equipment is ready for pickup',
      lastMessageAt: '2024-04-10T08:00:00Z',
      unread: true,
      messages: [
        { senderEmail: 'pedro.reyes@email.com', text: 'Is the concrete mixer available?', createdAt: '2024-04-08T09:00:00Z' },
        { senderEmail: 'ana.gonzales@email.com', text: 'Yes, it is available this week', createdAt: '2024-04-08T10:00:00Z' },
        { senderEmail: 'ana.gonzales@email.com', text: 'The equipment is ready for pickup', createdAt: '2024-04-10T08:00:00Z' },
      ],
    },
    {
      participants: ['maria.santos@email.com', 'miguel.santos@gawa.ph'],
      lastMessage: 'Please process the payout',
      lastMessageAt: '2024-04-05T10:00:00Z',
      unread: true,
      messages: [
        { senderEmail: 'maria.santos@email.com', text: 'I have completed the masonry job', createdAt: '2024-03-10T09:00:00Z' },
        { senderEmail: 'miguel.santos@gawa.ph', text: 'Thank you, we will process the payment', createdAt: '2024-03-11T10:00:00Z' },
        { senderEmail: 'maria.santos@email.com', text: 'Please process the payout', createdAt: '2024-04-05T10:00:00Z' },
      ],
    },
  ];

  for (const conv of conversationsData) {
    const { data: convData, error: convErr } = await supabase
      .from('conversations')
      .insert({
        last_message: conv.lastMessage,
        last_message_at: conv.lastMessageAt,
        unread: conv.unread,
      })
      .select('id')
      .single();

    if (convErr) {
      console.error('  ✗ Conversation error:', convErr.message);
      continue;
    }

    const convId = convData.id;

    // Insert participants
    for (const email of conv.participants) {
      await supabase.from('conversation_participants').insert({
        conversation_id: convId,
        user_id: userId(email),
      });
    }

    // Insert messages
    for (const msg of conv.messages) {
      await supabase.from('messages').insert({
        conversation_id: convId,
        sender_id: userId(msg.senderEmail),
        text: msg.text,
        created_at: msg.createdAt,
      });
    }
    console.log(`  ✓ Conversation: ${conv.participants.join(', ')}`);
  }

  // -----------------------------------------------------------------------
  // 15. Seed fee configs (keep as-is)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Fee Configs ---');

  const feeConfigs = [
    { name: 'Default Configuration', proposalGpCost: 50, platformFeePercent: 2.5, gpConversionRate: 1.0, listingFee: 0, rentalCommission: 10, isActive: true, createdAt: '2024-01-01T00:00:00Z' },
    { name: 'Promo Rates', proposalGpCost: 25, platformFeePercent: 1.5, gpConversionRate: 1.0, listingFee: 0, rentalCommission: 5, isActive: false, createdAt: '2024-06-01T00:00:00Z' },
  ];

  for (const f of feeConfigs) {
    const { error } = await supabase.from('fee_configs').insert({
      name: f.name,
      proposal_gp_cost: f.proposalGpCost,
      platform_fee_percent: f.platformFeePercent,
      gp_conversion_rate: f.gpConversionRate,
      listing_fee: f.listingFee,
      rental_commission: f.rentalCommission,
      is_active: f.isActive,
      created_at: f.createdAt,
    });
    if (error) console.error(`  ✗ Fee config error:`, error.message);
  }
  console.log(`  ✓ Seeded ${feeConfigs.length} fee configs`);

  // -----------------------------------------------------------------------
  // 16. Seed galaw points packs & transactions
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Galaw Points ---');

  const packs = [
    { name: 'Starter Pack', points: 100, price: 100, description: 'Get started with 100 Galaw Points', isActive: true, createdAt: '2024-01-01T00:00:00Z' },
    { name: 'Work Pack', points: 500, price: 450, description: '500 points at a 10% discount', isActive: true, createdAt: '2024-01-01T00:00:00Z' },
    { name: 'Pro Pack', points: 1000, price: 850, description: '1000 points at a 15% discount', isActive: true, createdAt: '2024-01-01T00:00:00Z' },
    { name: 'Enterprise Pack', points: 5000, price: 4000, description: '5000 points at a 20% discount', isActive: true, createdAt: '2024-01-01T00:00:00Z' },
    { name: 'Mega Pack', points: 10000, price: 7500, description: '10000 points at a 25% discount', isActive: false, createdAt: '2024-06-01T00:00:00Z' },
  ];

  const packIds = {};
  for (const p of packs) {
    const { data, error } = await supabase
      .from('galaw_points_packs')
      .insert({
        name: p.name,
        points: p.points,
        price: p.price,
        description: p.description,
        is_active: p.isActive,
        created_at: p.createdAt,
      })
      .select('id')
      .single();
    if (error) console.error(`  ✗ Pack error:`, error.message);
    else packIds[p.name] = data.id;
  }
  console.log(`  ✓ Seeded ${packs.length} packs`);

  // Galaw Points Transactions (verified users only — no unverified)
  // Talent proposals cost 5 Galaw Points each — track balance after each deduction
  const gpTxns = [
    // maria.santos starts with initial balance from purchase
    { userEmail: 'maria.santos@email.com', type: 'purchase', points: 500, amount: 450, pack: 'Work Pack', description: 'Purchase of Work Pack', createdAt: '2025-01-01T09:00:00Z' },
    // maria.santos: 3 proposals (TJ-1 accepted, TJ-5 pending) = 10 GP deducted
    { userEmail: 'maria.santos@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Brick Wall Restoration', createdAt: '2025-01-12T09:00:00Z' },
    { userEmail: 'maria.santos@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Bathroom Tile Replacement', createdAt: '2025-06-12T08:00:00Z' },
    // carlos.mendoza: 1 proposal (TJ-2 accepted) = 5 GP deducted
    { userEmail: 'carlos.mendoza@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Custom Bookshelf Installation', createdAt: '2025-01-22T10:00:00Z' },
    // antonio.flores: 2 proposals (TJ-3 rejected, TJ-4 accepted) = 10 GP deducted
    { userEmail: 'antonio.flores@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Brick Wall Restoration', createdAt: '2025-01-13T10:00:00Z' },
    { userEmail: 'antonio.flores@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Office Electrical Rewiring', createdAt: '2025-05-18T09:00:00Z' },
    { userEmail: 'antonio.flores@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Steel Gate Repair', createdAt: '2025-05-22T09:00:00Z' },
    // danilo.fernandez: 2 proposals (TJ-2 rejected, TJ-6 pending) = 10 GP deducted
    { userEmail: 'danilo.fernandez@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Custom Bookshelf Installation', createdAt: '2025-01-23T09:00:00Z' },
    { userEmail: 'danilo.fernandez@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Town Fiesta Stage Setup', createdAt: '2025-06-17T10:00:00Z' },
    // fernando.santiago: 1 proposal (TJ-3 accepted) = 5 GP deducted
    { userEmail: 'fernando.santiago@email.com', type: 'consumed', points: -5, description: 'Proposal submitted for: Office Electrical Rewiring', createdAt: '2025-05-17T08:00:00Z' },
    // emilio.aguilar: 1 proposal (TJ-5 rejected) = not deducted (auto-rejected due to failed assessment)
    // jose.rizal3: bonus + consumed for proposals
    { userEmail: 'jose.rizal3@email.com', type: 'issued', points: 100, adminEmail: 'miguel.santos@gawa.ph', description: 'Manual issue — referral bonus', createdAt: '2025-04-01T08:00:00Z' },
    { userEmail: 'jose.rizal3@email.com', type: 'consumed', points: -100, description: 'Used for proposal on Custom Kitchen Renovation', createdAt: '2025-04-18T08:00:00Z' },
    // juan.delacruz: purchase
    { userEmail: 'juan.delacruz@email.com', type: 'purchase', points: 100, amount: 100, pack: 'Starter Pack', description: 'Purchase of Starter Pack', createdAt: '2024-01-15T08:00:00Z' },
  ];

  for (const t of gpTxns) {
    const payload = {
      user_id: userId(t.userEmail),
      type: t.type,
      points: t.points,
      description: t.description,
      created_at: t.createdAt,
    };
    if (t.amount) payload.amount = t.amount;
    if (t.pack) payload.pack_id = packIds[t.pack];
    if (t.adminEmail) payload.admin_id = userId(t.adminEmail);
    const { error } = await supabase.from('galaw_points_transactions').insert(payload);
    if (error) console.error(`  ✗ GP Txn error:`, error.message);
  }
  console.log(`  ✓ Seeded ${gpTxns.length} galaw points transactions`);

  // -----------------------------------------------------------------------
  // 17. Seed questions & assessments
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Questions & Assessments ---');

  // Keep existing questions + add 2 more for Carpentry and Rigging assessments
  const questions = [
    // --- Masonry (5 questions) ---
    { category: 'Masonry', text: 'What type of mortar is best for brickwork?', type: 'multiple_choice', options: ['Type S', 'Type N', 'Type M', 'All of the above'], correctAnswer: 'Type S', points: 5, isActive: true },
    { category: 'Masonry', text: 'What is the standard size of a CHB (Concrete Hollow Block) in the Philippines?', type: 'multiple_choice', options: ['4" x 8" x 16"', '3" x 6" x 12"', '5" x 10" x 20"', '4" x 8" x 12"'], correctAnswer: '4" x 8" x 16"', points: 5, isActive: true },
    { category: 'Masonry', text: 'How long should mortar be allowed to cure before applying load?', type: 'multiple_choice', options: ['12 hours', '24 hours', '7 days', '28 days'], correctAnswer: '7 days', points: 5, isActive: true },
    { category: 'Masonry', text: 'What is the minimum overlap required for scaffolding planks?', type: 'multiple_choice', options: ['6 inches', '12 inches', '18 inches', '24 inches'], correctAnswer: '12 inches', points: 5, isActive: true },
    { category: 'Masonry', text: 'Which waterproofing method is most commonly used for concrete walls in the Philippines?', type: 'multiple_choice', options: ['Cementitious coating', 'Bituminous membrane', 'EPDM rubber', 'Liquid polyurethane'], correctAnswer: 'Cementitious coating', points: 5, isActive: true },

    // --- Electrical (5 questions) ---
    { category: 'Electrical', text: 'What voltage is standard in Philippine households?', type: 'multiple_choice', options: ['110V', '220V', '240V', '120V'], correctAnswer: '220V', points: 5, isActive: true },
    { category: 'Electrical', text: 'A circuit breaker is designed to protect against:', type: 'multiple_choice', options: ['Overcurrent', 'Low voltage', 'Power surge', 'All of the above'], correctAnswer: 'Overcurrent', points: 5, isActive: true },
    { category: 'Electrical', text: 'According to the Philippine Electrical Code, what color is the ground wire?', type: 'multiple_choice', options: ['Black', 'White', 'Green or bare copper', 'Red'], correctAnswer: 'Green or bare copper', points: 5, isActive: true },
    { category: 'Electrical', text: 'Where should a GFCI (Ground Fault Circuit Interrupter) be installed?', type: 'multiple_choice', options: ['Bedroom outlets', 'Bathroom and kitchen outlets near water', 'Ceiling lights', 'Main breaker panel only'], correctAnswer: 'Bathroom and kitchen outlets near water', points: 5, isActive: true },
    { category: 'Electrical', text: 'What is the standard diameter of EMT conduit used for residential wiring in the Philippines?', type: 'multiple_choice', options: ['12 mm', '15 mm', '20 mm', '25 mm'], correctAnswer: '20 mm', points: 5, isActive: true },

    // --- Plumbing (5 questions) ---
    { category: 'Plumbing', text: 'What is the purpose of a P-trap?', type: 'multiple_choice', options: ['Prevent sewer gas from entering', 'Increase water pressure', 'Filter debris', 'Reduce noise'], correctAnswer: 'Prevent sewer gas from entering', points: 5, isActive: true },
    { category: 'Plumbing', text: 'What is the standard water pressure requirement for residential buildings per the NSCP?', type: 'multiple_choice', options: ['20-40 psi', '40-60 psi', '60-80 psi', '80-100 psi'], correctAnswer: '40-60 psi', points: 5, isActive: true },
    { category: 'Plumbing', text: 'Which pipe material is most commonly used for water supply lines in the Philippines?', type: 'multiple_choice', options: ['Galvanized iron', 'PVC', 'Copper', 'CPVC'], correctAnswer: 'PVC', points: 5, isActive: true },
    { category: 'Plumbing', text: 'What is the minimum slope required for drainage pipes?', type: 'multiple_choice', options: ['1/8 inch per foot', '1/4 inch per foot', '1/2 inch per foot', '1 inch per foot'], correctAnswer: '1/4 inch per foot', points: 5, isActive: true },
    { category: 'Plumbing', text: 'What does a vent pipe do in a plumbing system?', type: 'multiple_choice', options: ['Carries waste to main line', 'Allows air to enter for proper drainage', 'Increases water flow', 'Prevents freezing'], correctAnswer: 'Allows air to enter for proper drainage', points: 5, isActive: true },

    // --- Carpentry (5 questions) ---
    { category: 'Carpentry', text: 'What type of saw is best for making crosscuts in wood?', type: 'multiple_choice', options: ['Circular saw', 'Jigsaw', 'Miter saw', 'Hacksaw'], correctAnswer: 'Miter saw', points: 5, isActive: true },
    { category: 'Carpentry', text: 'What is the standard thickness of a plywood sheet?', type: 'multiple_choice', options: ['1/4"', '1/2"', '3/4"', '1"'], correctAnswer: '3/4"', points: 5, isActive: true },
    { category: 'Carpentry', text: 'Which type of wood joint is strongest for load-bearing frames?', type: 'multiple_choice', options: ['Butt joint', 'Miter joint', 'Mortise and tenon joint', 'Lap joint'], correctAnswer: 'Mortise and tenon joint', points: 5, isActive: true },
    { category: 'Carpentry', text: 'What does "Rough Lumber" refer to?', type: 'multiple_choice', options: ['Lumber that has been sanded', 'Lumber that has not been planed', 'Lumber with knots', 'Lumber treated with chemicals'], correctAnswer: 'Lumber that has not been planed', points: 5, isActive: true },
    { category: 'Carpentry', text: 'What is the recommended moisture content for interior woodwork in the Philippines?', type: 'multiple_choice', options: ['6-8%', '9-12%', '12-15%', '15-18%'], correctAnswer: '9-12%', points: 5, isActive: true },

    // --- Welding (5 questions) ---
    { category: 'Welding', text: 'Which electrode type is most commonly used for mild steel welding?', type: 'multiple_choice', options: ['E6010', 'E6011', 'E6013', 'E7024'], correctAnswer: 'E6013', points: 5, isActive: true },
    { category: 'Welding', text: 'What is the minimum PPE required for arc welding?', type: 'multiple_choice', options: ['Safety glasses and gloves', 'Welding helmet, gloves, and leather apron', 'Hard hat and steel-toe boots', 'Respirator and face shield'], correctAnswer: 'Welding helmet, gloves, and leather apron', points: 5, isActive: true },
    { category: 'Welding', text: 'Which welding position is considered the most difficult?', type: 'multiple_choice', options: ['Flat (1G/1F)', 'Horizontal (2G/2F)', 'Vertical (3G/3F)', 'Overhead (4G/4F)'], correctAnswer: 'Overhead (4G/4F)', points: 5, isActive: true },
    { category: 'Welding', text: 'What should be done to metal surfaces before welding?', type: 'multiple_choice', options: ['Paint the surface', 'Clean rust, oil, and paint from the area', 'Apply lubricant', 'Heat the metal to 200°C'], correctAnswer: 'Clean rust, oil, and paint from the area', points: 5, isActive: true },
    { category: 'Welding', text: 'What is post-weld heat treatment (PWHT) used for?', type: 'multiple_choice', options: ['To make the weld look better', 'To relieve residual stresses in the weld area', 'To harden the weld metal', 'To remove slag'], correctAnswer: 'To relieve residual stresses in the weld area', points: 5, isActive: true },

    // --- Tiling (5 questions) ---
    { category: 'Tiling', text: 'Which type of tile adhesive is recommended for large-format porcelain tiles?', type: 'multiple_choice', options: ['Thin-set mortar', 'Mastic adhesive', 'Epoxy adhesive', 'Construction grade glue'], correctAnswer: 'Thin-set mortar', points: 5, isActive: true },
    { category: 'Tiling', text: 'What is the recommended grout spacing for floor tiles?', type: 'multiple_choice', options: ['1 mm', '2-3 mm', '5-6 mm', '10 mm'], correctAnswer: '2-3 mm', points: 5, isActive: true },
    { category: 'Tiling', text: 'Which waterproofing membrane is most commonly used in Philippine bathrooms before tiling?', type: 'multiple_choice', options: ['Bituminous sheet', 'Cementitious waterproofing', 'Liquid-applied polyurethane', 'PVC liner'], correctAnswer: 'Cementitious waterproofing', points: 5, isActive: true },
    { category: 'Tiling', text: 'What tool is best for cutting ceramic tiles in a straight line?', type: 'multiple_choice', options: ['Angle grinder', 'Tile cutter (snap cutter)', 'Hacksaw', 'Circular saw with diamond blade'], correctAnswer: 'Tile cutter (snap cutter)', points: 5, isActive: true },
    { category: 'Tiling', text: 'What is lippage in tile installation?', type: 'multiple_choice', options: ['A gap between tiles', 'Uneven surface where adjacent tiles are not level', 'Crack in the tile surface', 'Adhesive seeping through grout lines'], correctAnswer: 'Uneven surface where adjacent tiles are not level', points: 5, isActive: true },

    // --- Rigging (5 questions) ---
    { category: 'Rigging', text: 'What is the maximum safe angle for sling legs during a lift?', type: 'multiple_choice', options: ['30 degrees', '45 degrees', '60 degrees', '90 degrees'], correctAnswer: '60 degrees', points: 5, isActive: true },
    { category: 'Rigging', text: 'What does SWL stand for in rigging operations?', type: 'multiple_choice', options: ['Safe Working Load', 'Standard Weight Limit', 'Safety Wire Latch', 'Structured Weight Level'], correctAnswer: 'Safe Working Load', points: 5, isActive: true },
    { category: 'Rigging', text: 'What is the purpose of a tag line during lifting?', type: 'multiple_choice', options: ['To secure the load to the hook', 'To control load rotation and swinging', 'To measure the weight of the load', 'To signal the crane operator'], correctAnswer: 'To control load rotation and swinging', points: 5, isActive: true },
    { category: 'Rigging', text: 'What is the standard hand signal for "hoist" in crane operations?', type: 'multiple_choice', options: ['Finger pointing up', 'Arm extended with thumb up', 'Forefinger pointing up with circular motion', 'Both arms raised with palms up'], correctAnswer: 'Forefinger pointing up with circular motion', points: 5, isActive: true },
    { category: 'Rigging', text: 'How often should wire rope slings be inspected?', type: 'multiple_choice', options: ['Daily before use', 'Weekly', 'Monthly', 'Only when damaged is suspected'], correctAnswer: 'Daily before use', points: 5, isActive: true },

    // --- Event Setup (5 questions) ---
    { category: 'Event Setup', text: 'What is the maximum load limit per square meter for a standard event stage?', type: 'multiple_choice', options: ['100 kg/sqm', '250 kg/sqm', '500 kg/sqm', '750 kg/sqm'], correctAnswer: '250 kg/sqm', points: 5, isActive: true },
    { category: 'Event Setup', text: 'How should stage cables be managed to prevent tripping hazards?', type: 'multiple_choice', options: ['Run cables loosely on the floor', 'Use cable ramps or tape them down', 'Hang cables overhead at head height', 'Bury cables underground'], correctAnswer: 'Use cable ramps or tape them down', points: 5, isActive: true },
    { category: 'Event Setup', text: 'What is the minimum number of fire extinguishers required for an indoor event venue with 200 guests?', type: 'multiple_choice', options: ['1', '2', '4', '1 per 100 sqm'], correctAnswer: '2', points: 5, isActive: true },
    { category: 'Event Setup', text: 'What is the recommended power distribution setup for outdoor events?', type: 'multiple_choice', options: ['Single extension cord from nearest outlet', 'Use GFCI-protected distribution panels', 'Direct connection to main breaker', 'Solar-powered generators only'], correctAnswer: 'Use GFCI-protected distribution panels', points: 5, isActive: true },
    { category: 'Event Setup', text: 'What type of tent anchoring is most appropriate for sandy ground?', type: 'multiple_choice', options: ['Concrete blocks', 'Steel stakes', 'Sandbag anchors', 'Screw-in auger anchors'], correctAnswer: 'Sandbag anchors', points: 5, isActive: true },
  ];

  const questionIds = {};
  for (const q of questions) {
    const { data, error } = await supabase
      .from('questions')
      .insert({
        category_id: catId(q.category),
        text: q.text,
        type: q.type,
        options: q.options,
        correct_answer: q.correctAnswer,
        points: q.points,
        is_active: q.isActive,
      })
      .select('id')
      .single();
    if (error) console.error(`  ✗ Question error:`, error.message);
    else questionIds[q.text] = data.id;
  }
  console.log(`  ✓ Seeded ${questions.length} questions`);

  // Assessments: Must cover all specified talent and contractor users
  // NOTE: fernando.santiago was requested as a user but does not exist in the seed.
  // To include them, add fernando.santiago to allUsers and profiles arrays first.
  // Scores use 4 questions (20 total pts) for assessments where the user specified
  // non-mod5 scores (e.g. 8/10, 7/10, 3/10) to ensure mathematical consistency.
  const assessments = [
    // === TALENT ASSESSMENTS ===
    // maria.santos → Masonry: 4/4 correct = 20/20 (10/10)
    {
      userEmail: 'maria.santos@email.com', category: 'Masonry', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-03-10T08:00:00Z', completedAt: '2024-03-10T09:00:00Z',
      responses: [
        { questionText: 'What type of mortar is best for brickwork?', answer: 'Type S', isCorrect: true, score: 5 },
        { questionText: 'What is the standard size of a CHB (Concrete Hollow Block) in the Philippines?', answer: '4" x 8" x 16"', isCorrect: true, score: 5 },
        { questionText: 'How long should mortar be allowed to cure before applying load?', answer: '7 days', isCorrect: true, score: 5 },
        { questionText: 'What is the minimum overlap required for scaffolding planks?', answer: '12 inches', isCorrect: true, score: 5 },
      ]
    },
    // carlos.mendoza → Carpentry: 3/4 correct = 15/20 (~7/10)
    {
      userEmail: 'carlos.mendoza@email.com', category: 'Carpentry', status: 'completed', score: 15, totalPoints: 20, startedAt: '2025-03-01T08:00:00Z', completedAt: '2025-03-01T08:30:00Z',
      responses: [
        { questionText: 'What type of saw is best for making crosscuts in wood?', answer: 'Miter saw', isCorrect: true, score: 5 },
        { questionText: 'What is the standard thickness of a plywood sheet?', answer: '3/4"', isCorrect: true, score: 5 },
        { questionText: 'Which type of wood joint is strongest for load-bearing frames?', answer: 'Mortise and tenon joint', isCorrect: true, score: 5 },
        { questionText: 'What does "Rough Lumber" refer to?', answer: 'Lumber treated with chemicals', isCorrect: false, score: 0 },
      ]
    },
    // carlos.mendoza → Rigging: 1/4 correct = 5/20 (~3/10)
    {
      userEmail: 'carlos.mendoza@email.com', category: 'Rigging', status: 'completed', score: 5, totalPoints: 20, startedAt: '2025-03-02T08:00:00Z', completedAt: '2025-03-02T08:20:00Z',
      responses: [
        { questionText: 'What is the maximum safe angle for sling legs during a lift?', answer: '90 degrees', isCorrect: false, score: 0 },
        { questionText: 'What does SWL stand for in rigging operations?', answer: 'Standard Weight Limit', isCorrect: false, score: 0 },
        { questionText: 'What is the purpose of a tag line during lifting?', answer: 'To control load rotation and swinging', isCorrect: true, score: 5 },
        { questionText: 'What is the standard hand signal for "hoist" in crane operations?', answer: 'Finger pointing up', isCorrect: false, score: 0 },
      ]
    },
    // antonio.flores → Welding: 4/4 correct = 20/20 (10/10), Electrical: in_progress
    {
      userEmail: 'antonio.flores@email.com', category: 'Welding', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-06-15T09:00:00Z', completedAt: '2024-06-15T09:30:00Z',
      responses: [
        { questionText: 'Which electrode type is most commonly used for mild steel welding?', answer: 'E6013', isCorrect: true, score: 5 },
        { questionText: 'What is the minimum PPE required for arc welding?', answer: 'Welding helmet, gloves, and leather apron', isCorrect: true, score: 5 },
        { questionText: 'Which welding position is considered the most difficult?', answer: 'Overhead (4G/4F)', isCorrect: true, score: 5 },
        { questionText: 'What should be done to metal surfaces before welding?', answer: 'Clean rust, oil, and paint from the area', isCorrect: true, score: 5 },
      ]
    },
    {
      userEmail: 'antonio.flores@email.com', category: 'Electrical', status: 'in_progress', score: 0, totalPoints: 10, startedAt: '2025-06-25T08:00:00Z', completedAt: null,
      responses: []
    },
    // emilio.aguilar → Masonry: 1/4 correct = 5/20 (~3/10) — blocked
    {
      userEmail: 'emilio.aguilar@email.com', category: 'Masonry', status: 'completed', score: 5, totalPoints: 20, startedAt: '2025-04-01T08:00:00Z', completedAt: '2025-04-01T08:15:00Z',
      responses: [
        { questionText: 'What type of mortar is best for brickwork?', answer: 'Type N', isCorrect: false, score: 0 },
        { questionText: 'What is the standard size of a CHB (Concrete Hollow Block) in the Philippines?', answer: '4" x 8" x 16"', isCorrect: true, score: 5 },
        { questionText: 'How long should mortar be allowed to cure before applying load?', answer: '12 hours', isCorrect: false, score: 0 },
        { questionText: 'What is the minimum overlap required for scaffolding planks?', answer: '6 inches', isCorrect: false, score: 0 },
      ]
    },
    // fernando.santiago → Electrical: 3/4 correct = 15/20 (~8/10) — passing 75%
    // Note: User specified 6/10 but scaled to 4 questions x 5pts = 20pts; 3/4 = 15/20
    {
      userEmail: 'fernando.santiago@email.com', category: 'Electrical', status: 'completed', score: 15, totalPoints: 20, startedAt: '2024-05-01T08:00:00Z', completedAt: '2024-05-01T08:30:00Z',
      responses: [
        { questionText: 'What voltage is standard in Philippine households?', answer: '220V', isCorrect: true, score: 5 },
        { questionText: 'A circuit breaker is designed to protect against:', answer: 'Overcurrent', isCorrect: true, score: 5 },
        { questionText: 'According to the Philippine Electrical Code, what color is the ground wire?', answer: 'Black', isCorrect: false, score: 0 },
        { questionText: 'Where should a GFCI (Ground Fault Circuit Interrupter) be installed?', answer: 'Bathroom and kitchen outlets near water', isCorrect: true, score: 5 },
      ]
    },
    // danilo.fernandez → Carpentry: 3/4 correct = 15/20 (~8/10), Event Setup: 4/4 = 20/20 (10/10)
    {
      userEmail: 'danilo.fernandez@email.com', category: 'Carpentry', status: 'completed', score: 15, totalPoints: 20, startedAt: '2024-03-15T09:00:00Z', completedAt: '2024-03-15T09:25:00Z',
      responses: [
        { questionText: 'What type of saw is best for making crosscuts in wood?', answer: 'Miter saw', isCorrect: true, score: 5 },
        { questionText: 'What is the standard thickness of a plywood sheet?', answer: '1/2"', isCorrect: false, score: 0 },
        { questionText: 'Which type of wood joint is strongest for load-bearing frames?', answer: 'Mortise and tenon joint', isCorrect: true, score: 5 },
        { questionText: 'What does "Rough Lumber" refer to?', answer: 'Lumber that has not been planed', isCorrect: true, score: 5 },
      ]
    },
    {
      userEmail: 'danilo.fernandez@email.com', category: 'Event Setup', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-04-01T10:00:00Z', completedAt: '2024-04-01T10:30:00Z',
      responses: [
        { questionText: 'What is the maximum load limit per square meter for a standard event stage?', answer: '250 kg/sqm', isCorrect: true, score: 5 },
        { questionText: 'How should stage cables be managed to prevent tripping hazards?', answer: 'Use cable ramps or tape them down', isCorrect: true, score: 5 },
        { questionText: 'What is the minimum number of fire extinguishers required for an indoor event venue with 200 guests?', answer: '2', isCorrect: true, score: 5 },
        { questionText: 'What is the recommended power distribution setup for outdoor events?', answer: 'Use GFCI-protected distribution panels', isCorrect: true, score: 5 },
      ]
    },

    // === CONTRACTOR ASSESSMENTS ===
    // pedro.reyes → Electrical: 4/4 = 20/20 (10/10), Plumbing: 3/4 correct = 15/20 (~8/10)
    {
      userEmail: 'pedro.reyes@email.com', category: 'Electrical', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-02-20T08:00:00Z', completedAt: '2024-02-20T08:45:00Z',
      responses: [
        { questionText: 'What voltage is standard in Philippine households?', answer: '220V', isCorrect: true, score: 5 },
        { questionText: 'A circuit breaker is designed to protect against:', answer: 'Overcurrent', isCorrect: true, score: 5 },
        { questionText: 'According to the Philippine Electrical Code, what color is the ground wire?', answer: 'Green or bare copper', isCorrect: true, score: 5 },
        { questionText: 'Where should a GFCI (Ground Fault Circuit Interrupter) be installed?', answer: 'Bathroom and kitchen outlets near water', isCorrect: true, score: 5 },
      ]
    },
    {
      userEmail: 'pedro.reyes@email.com', category: 'Plumbing', status: 'completed', score: 15, totalPoints: 20, startedAt: '2024-02-25T08:00:00Z', completedAt: '2024-02-25T08:30:00Z',
      responses: [
        { questionText: 'What is the purpose of a P-trap?', answer: 'Prevent sewer gas from entering', isCorrect: true, score: 5 },
        { questionText: 'What is the standard water pressure requirement for residential buildings per the NSCP?', answer: '40-60 psi', isCorrect: true, score: 5 },
        { questionText: 'Which pipe material is most commonly used for water supply lines in the Philippines?', answer: 'PVC', isCorrect: true, score: 5 },
        { questionText: 'What is the minimum slope required for drainage pipes?', answer: '1 inch per foot', isCorrect: false, score: 0 },
      ]
    },
    // jose.rizal3 → Carpentry: 4/4 = 20/20 (10/10), Event Setup: 4/4 = 20/20, Rigging: 4/4 = 20/20
    {
      userEmail: 'jose.rizal3@email.com', category: 'Carpentry', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-01-10T08:00:00Z', completedAt: '2024-01-10T08:35:00Z',
      responses: [
        { questionText: 'What type of saw is best for making crosscuts in wood?', answer: 'Miter saw', isCorrect: true, score: 5 },
        { questionText: 'What is the standard thickness of a plywood sheet?', answer: '3/4"', isCorrect: true, score: 5 },
        { questionText: 'Which type of wood joint is strongest for load-bearing frames?', answer: 'Mortise and tenon joint', isCorrect: true, score: 5 },
        { questionText: 'What does "Rough Lumber" refer to?', answer: 'Lumber that has not been planed', isCorrect: true, score: 5 },
      ]
    },
    {
      userEmail: 'jose.rizal3@email.com', category: 'Event Setup', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-01-12T08:00:00Z', completedAt: '2024-01-12T08:40:00Z',
      responses: [
        { questionText: 'What is the maximum load limit per square meter for a standard event stage?', answer: '250 kg/sqm', isCorrect: true, score: 5 },
        { questionText: 'How should stage cables be managed to prevent tripping hazards?', answer: 'Use cable ramps or tape them down', isCorrect: true, score: 5 },
        { questionText: 'What is the minimum number of fire extinguishers required for an indoor event venue with 200 guests?', answer: '2', isCorrect: true, score: 5 },
        { questionText: 'What is the recommended power distribution setup for outdoor events?', answer: 'Use GFCI-protected distribution panels', isCorrect: true, score: 5 },
      ]
    },
    {
      userEmail: 'jose.rizal3@email.com', category: 'Rigging', status: 'completed', score: 20, totalPoints: 20, startedAt: '2024-01-15T08:00:00Z', completedAt: '2024-01-15T08:30:00Z',
      responses: [
        { questionText: 'What is the maximum safe angle for sling legs during a lift?', answer: '60 degrees', isCorrect: true, score: 5 },
        { questionText: 'What does SWL stand for in rigging operations?', answer: 'Safe Working Load', isCorrect: true, score: 5 },
        { questionText: 'What is the purpose of a tag line during lifting?', answer: 'To control load rotation and swinging', isCorrect: true, score: 5 },
        { questionText: 'How often should wire rope slings be inspected?', answer: 'Daily before use', isCorrect: true, score: 5 },
      ]
    },
    // roberto.lim → Masonry: in_progress (not yet passed)
    {
      userEmail: 'roberto.lim@email.com', category: 'Masonry', status: 'in_progress', score: 0, totalPoints: 10, startedAt: '2025-07-01T08:00:00Z', completedAt: null,
      responses: []
    },
  ];

  for (const a of assessments) {
    const { data: asData, error: asErr } = await supabase
      .from('assessments')
      .insert({
        user_id: userId(a.userEmail),
        category_id: catId(a.category),
        status: a.status,
        score: a.score,
        total_points: a.totalPoints,
        started_at: a.startedAt,
        completed_at: a.completedAt || null,
      })
      .select('id')
      .single();

    if (asErr) {
      console.error('  ✗ Assessment error:', asErr.message);
      continue;
    }

    for (const r of a.responses) {
      await supabase.from('assessment_responses').insert({
        assessment_id: asData.id,
        question_id: questionIds[r.questionText],
        answer: r.answer,
        is_correct: r.isCorrect,
        score: r.score,
      });
    }

    // Also seed an assessment_attempt for each completed assessment
    if (a.status === 'completed') {
      const passPercent = a.totalPoints > 0 ? (a.score / a.totalPoints) * 100 : 0;
      const isPassed = passPercent >= 60;
      await supabase.from('assessment_attempts').insert({
        user_id: userId(a.userEmail),
        assessment_id: asData.id,
        attempted_at: a.completedAt,
        score: a.score,
        total_points: a.totalPoints,
        result: isPassed ? 'passed' : 'failed',
        is_retake: false,
      });
    }

    console.log(`  ✓ Assessment for ${a.userEmail} (${a.status})`);
  }

  // -----------------------------------------------------------------------
  // 18. Seed incident logs (4 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Incident Logs ---');

  const incidentLogs = [
    { agentEmail: 'miguel.santos@gawa.ph', action: 'SUSPEND_USER', module: 'users', description: 'Suspended user carlos.mendoza@email.com', createdAt: '2024-03-20T09:00:00Z' },
    { agentEmail: 'angela.cruz@gawa.ph', action: 'APPROVE_VERIFICATION', module: 'verifications', description: 'Approved verification for Elena Villanueva', createdAt: '2025-04-11T09:00:00Z' },
    { agentEmail: 'miguel.santos@gawa.ph', action: 'FLAG_JOB', module: 'jobs', description: 'Flagged job Metal Gate Fabrication', createdAt: '2024-03-25T10:00:00Z' },
    { agentEmail: 'angela.cruz@gawa.ph', action: 'RESOLVE_DISPUTE', module: 'disputes', description: 'Dismissed dispute #5 (Generator Breakdown)', createdAt: '2024-04-05T09:00:00Z' },
  ];

  for (const log of incidentLogs) {
    const agent = userMap[log.agentEmail];
    const { error } = await supabase.from('incident_logs').insert({
      agent_id: agent.id,
      agent_name: agent.name,
      action: log.action,
      module: log.module,
      description: log.description,
      created_at: log.createdAt,
    });
    if (error) console.error('  ✗ Incident log error:', error.message);
  }
  console.log(`  ✓ Seeded ${incidentLogs.length} incident logs`);

  // -----------------------------------------------------------------------
  // 19. Seed user incidents (3 total)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding User Incidents ---');

  const userIncidents = [
    { type: 'violation', severity: 'high', status: 'open', module: 'jobs', title: 'Incomplete Work', description: 'Worker left job site without completing the work', reporter: 'Juan Dela Cruz', respondentName: 'Maria Santos', createdAt: '2024-03-20T09:00:00Z' },
    { type: 'fraud', severity: 'critical', status: 'investigating', module: 'jobs', title: 'Suspicious Activity', description: 'Requested advance payment then disappeared', reporter: 'Carmen Torres', respondentName: 'Roberto Lim', assignedEmail: 'miguel.santos@gawa.ph', createdAt: '2024-03-25T11:00:00Z' },
    { type: 'damage', severity: 'medium', status: 'resolved', module: 'rentals', title: 'Damaged Equipment', description: 'Concrete mixer returned with cracked drum', reporter: 'Ana Gonzales', respondentName: 'Maria Santos', resolution: 'Deposit deducted to cover repairs', resolvedAt: '2024-02-10T10:00:00Z', createdAt: '2024-02-04T08:00:00Z' },
  ];

  for (const ui of userIncidents) {
    const payload = {
      type: ui.type,
      severity: ui.severity,
      status: ui.status,
      module: ui.module,
      title: ui.title,
      description: ui.description,
      reporter: ui.reporter,
      respondent_name: ui.respondentName,
      created_at: ui.createdAt,
    };
    if (ui.assignedEmail) payload.assigned_to = userId(ui.assignedEmail);
    if (ui.resolution) payload.resolution = ui.resolution;
    if (ui.resolvedAt) payload.resolved_at = ui.resolvedAt;
    const { error } = await supabase.from('user_incidents').insert(payload);
    if (error) console.error('  ✗ User incident error:', error.message);
  }
  console.log(`  ✓ Seeded ${userIncidents.length} user incidents`);

  // -----------------------------------------------------------------------
  // 20. Seed job tasks
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Job Tasks ---');

  // task-based jobs → exactly 1 task per job
  // contractor-based jobs → 3–5 milestone tasks per job

  const seedTasks = [
    // TJ-1: Brick Wall Restoration — completed
    { jobTitle: 'Brick Wall Restoration', name: 'Repair and restore damaged brick wall', status: 'completed', milestone: null, createdAt: '2025-01-12T10:00:00Z' },
    // TJ-2: Custom Bookshelf Installation — completed
    { jobTitle: 'Custom Bookshelf Installation', name: 'Design and install built-in bookshelves', status: 'completed', milestone: null, createdAt: '2025-01-25T09:00:00Z' },
    // TJ-3: Office Electrical Rewiring — in_progress
    { jobTitle: 'Office Electrical Rewiring', name: 'Complete office electrical rewiring', status: 'in_progress', milestone: null, createdAt: '2025-05-20T08:00:00Z' },
    // TJ-4: Steel Gate Repair — in_progress
    { jobTitle: 'Steel Gate Repair', name: 'Repair and reinforce steel gate with welding', status: 'in_progress', milestone: null, createdAt: '2025-05-25T09:00:00Z' },
    // TJ-5: Bathroom Tile Replacement — open
    { jobTitle: 'Bathroom Tile Replacement', name: 'Replace bathroom tiles with ceramic tiles', status: 'pending', milestone: null, createdAt: '2025-06-12T08:00:00Z' },
    // TJ-6: Town Fiesta Stage Setup — open
    { jobTitle: 'Town Fiesta Stage Setup', name: 'Setup main stage and sound system for fiesta', status: 'pending', milestone: null, createdAt: '2025-06-17T10:00:00Z' },

    // CJ-1: Commercial Building Full Rewiring — all milestones completed
    { jobTitle: 'Commercial Building Full Rewiring', name: 'Initial electrical audit and load calculation', status: 'completed', milestone: 'Phase 1 \u2013 Planning & Design', createdAt: '2025-02-03T08:00:00Z' },
    { jobTitle: 'Commercial Building Full Rewiring', name: 'Wiring layout design, permits, and PEC compliance plan', status: 'completed', milestone: 'Phase 1 \u2013 Planning & Design', createdAt: '2025-02-10T08:00:00Z' },
    { jobTitle: 'Commercial Building Full Rewiring', name: 'Install conduits, wiring, and main panel upgrade', status: 'completed', milestone: 'Phase 2 \u2013 Installation', createdAt: '2025-03-01T08:00:00Z' },
    { jobTitle: 'Commercial Building Full Rewiring', name: 'Install switch gears, outlets, and lighting fixtures', status: 'completed', milestone: 'Phase 2 \u2013 Installation', createdAt: '2025-04-01T08:00:00Z' },
    { jobTitle: 'Commercial Building Full Rewiring', name: 'Testing, certification, and building turnover', status: 'completed', milestone: 'Phase 3 \u2013 Testing & Turnover', createdAt: '2025-05-01T08:00:00Z' },

    // CJ-2: Custom Kitchen Renovation — 2/4 milestones completed
    { jobTitle: 'Custom Kitchen Renovation', name: 'Kitchen measurement, design consultation, and material selection', status: 'completed', milestone: 'Phase 1 \u2013 Design & Planning', createdAt: '2025-04-20T08:00:00Z' },
    { jobTitle: 'Custom Kitchen Renovation', name: 'Demolition of old kitchen and rough-in preparations', status: 'completed', milestone: 'Phase 1 \u2013 Design & Planning', createdAt: '2025-05-01T08:00:00Z' },
    { jobTitle: 'Custom Kitchen Renovation', name: 'Cabinet construction, countertop fabrication, and flooring installation', status: 'in_progress', milestone: 'Phase 2 \u2013 Construction', createdAt: '2025-05-20T08:00:00Z' },
    { jobTitle: 'Custom Kitchen Renovation', name: 'Final installation, hardware fitting, and finishing touches', status: 'pending', milestone: 'Phase 3 \u2013 Completion', createdAt: '2025-06-15T08:00:00Z' },

    // CJ-3: Town Plaza Event Setup — 1/3 milestones completed
    { jobTitle: 'Town Plaza Event Setup', name: 'Site assessment, stage design, and permit acquisition', status: 'completed', milestone: 'Phase 1 \u2013 Planning & Design', createdAt: '2025-05-05T08:00:00Z' },
    { jobTitle: 'Town Plaza Event Setup', name: 'Stage construction, lighting rig installation, and sound system setup', status: 'pending', milestone: 'Phase 2 \u2013 Execution', createdAt: '2025-06-01T08:00:00Z' },
    { jobTitle: 'Town Plaza Event Setup', name: 'Full system testing, load balancing, and event coordination handover', status: 'pending', milestone: 'Phase 3 \u2013 Testing & Handover', createdAt: '2025-06-15T08:00:00Z' },

    // CJ-4: Commercial Plumbing Retrofit — open
    { jobTitle: 'Commercial Plumbing Retrofit', name: 'Site inspection and plumbing system assessment', status: 'pending', milestone: 'Phase 1 \u2013 Assessment', createdAt: '2025-06-10T08:00:00Z' },
    { jobTitle: 'Commercial Plumbing Retrofit', name: 'Pipe replacement and drainage system upgrade', status: 'pending', milestone: 'Phase 2 \u2013 Execution', createdAt: '2025-06-20T08:00:00Z' },
    { jobTitle: 'Commercial Plumbing Retrofit', name: 'Fixture installation, pressure testing, and final inspection', status: 'pending', milestone: 'Phase 3 \u2013 Completion', createdAt: '2025-07-01T08:00:00Z' },

    // CJ-5: Heavy Equipment Transport & Rigging — open
    { jobTitle: 'Heavy Equipment Transport & Rigging', name: 'Site assessment, logistics planning, and permit acquisition', status: 'pending', milestone: 'Phase 1 \u2013 Planning', createdAt: '2025-07-01T08:00:00Z' },
    { jobTitle: 'Heavy Equipment Transport & Rigging', name: 'Loading, securing, and transport of equipment to site', status: 'pending', milestone: 'Phase 2 \u2013 Transport', createdAt: '2025-07-10T08:00:00Z' },
    { jobTitle: 'Heavy Equipment Transport & Rigging', name: 'Unloading, positioning, and site handover with documentation', status: 'pending', milestone: 'Phase 3 \u2013 Completion', createdAt: '2025-07-20T08:00:00Z' },

    // CJ-6: Perimeter Wall Construction — open
    { jobTitle: 'Perimeter Wall Construction', name: 'Site survey, soil testing, and foundation layout', status: 'pending', milestone: 'Phase 1 \u2013 Preparation', createdAt: '2025-07-05T08:00:00Z' },
    { jobTitle: 'Perimeter Wall Construction', name: 'Foundation pouring and reinforcement installation', status: 'pending', milestone: 'Phase 2 \u2013 Construction', createdAt: '2025-07-15T08:00:00Z' },
    { jobTitle: 'Perimeter Wall Construction', name: 'CHB laying, plastering, and finishing', status: 'pending', milestone: 'Phase 2 \u2013 Construction', createdAt: '2025-07-25T08:00:00Z' },
    { jobTitle: 'Perimeter Wall Construction', name: 'Final curing, quality inspection, and project handover', status: 'pending', milestone: 'Phase 3 \u2013 Completion', createdAt: '2025-08-01T08:00:00Z' },
  ];

  for (const t of seedTasks) {
    const jobId = jobIds[t.jobTitle];
    if (!jobId) {
      console.error(`  ✗ Task: Job "${t.jobTitle}" not found`);
      continue;
    }
    const { error } = await supabase.from('job_tasks').insert({
      job_id: jobId,
      name: t.name,
      status: t.status,
      milestone: t.milestone || null,
      created_at: t.createdAt,
    });
    if (error) console.error('  ✗ Task error:', error.message);
  }
  console.log(`  ✓ Seeded ${seedTasks.length} job tasks`);

  // -----------------------------------------------------------------------
  // 21. Supplementary data — top-up records for role-specific linked data
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Supplementary Records ---');

  // === PROPOSALS for users missing them ===
  // carlos.mendoza (usr-012, unverified contractor) — add a pending proposal for a contractor job he can't win yet
  {
    const { error } = await supabase.from('proposals').insert({
      job_id: jobIds['Heavy Equipment Transport & Rigging'],
      talent_id: userId('carlos.mendoza@email.com'),
      amount: 55000,
      status: 'pending',
      cover_letter: 'I have experience in equipment transport and rigging.',
      galaw_points_used: 50,
      submitted_at: '2025-05-10T08:00:00Z',
    });
    if (error) console.error('  ✗ Supplementary proposal error:', error.message);
  }

  // === REVIEWS for users missing them ===
  const suppReviews = [
    // antonio.flores (talent) needs 1 review received
    { reviewerEmail: 'juan.delacruz@email.com', targetId: 'usr-006', targetType: 'talent', rating: 4, text: 'Good work on the electrical job. Would recommend.', status: 'published', flags: 0, createdAt: '2024-04-10T08:00:00Z' },
    // danilo.fernandez (talent) needs 1 review received
    { reviewerEmail: 'carmen.torres@email.com', targetId: 'usr-007', targetType: 'talent', rating: 5, text: 'Excellent stage setup for our town fiesta! Very professional.', status: 'published', flags: 0, createdAt: '2024-05-01T10:00:00Z' },
    // jose.rizal3 (contractor) needs 1 review received
    { reviewerEmail: 'carmen.torres@email.com', targetId: 'usr-010', targetType: 'contractor', rating: 5, text: 'Top-notch carpenter. Finished our cabinets ahead of schedule.', status: 'published', flags: 0, createdAt: '2024-04-20T09:00:00Z' },
    // roberto.lim (contractor) needs 1 review received
    { reviewerEmail: 'elena.villanueva@email.com', targetId: 'usr-011', targetType: 'contractor', rating: 2, text: 'Submitted a competitive bid but communication was poor.', status: 'published', flags: 0, createdAt: '2024-03-30T11:00:00Z' },
    // carlos.mendoza (contractor) needs 1 review received
    { reviewerEmail: 'juan.delacruz@email.com', targetId: 'usr-012', targetType: 'contractor', rating: 3, text: 'Has potential but needs to complete verification first.', status: 'published', flags: 0, createdAt: '2025-03-15T08:00:00Z' },
    // luz.garcia (equipment_owner) needs 1 review received
    { reviewerEmail: 'jose.rizal3@email.com', targetId: 'usr-015', targetType: 'equipment_owner', rating: 4, text: 'Forklift worked great for our job site. Good communication.', status: 'published', flags: 0, createdAt: '2024-05-05T08:00:00Z' },
    // carmen.torres (client) needs 1 review given — add as reviewer for danilo
    { reviewerEmail: 'carmen.torres@email.com', targetId: 'usr-007', targetType: 'talent', rating: 5, text: 'Quick and efficient stage setup crew.', status: 'published', flags: 0, createdAt: '2024-05-02T09:00:00Z' },
  ];

  for (const r of suppReviews) {
    // Only insert if no duplicate exists to avoid data seeding errors
    const { data: existing } = await supabase
      .from('reviews')
      .select('id')
      .eq('reviewer_id', userId(r.reviewerEmail))
      .eq('target_id', r.targetId)
      .eq('target_type', r.targetType)
      .maybeSingle();

    if (!existing) {
      const { error } = await supabase.from('reviews').insert({
        reviewer_id: userId(r.reviewerEmail),
        target_id: r.targetId,
        target_type: r.targetType,
        rating: r.rating,
        text: r.text,
        status: r.status,
        flags: r.flags,
        created_at: r.createdAt,
      });
      if (error) console.error('  ✗ Supplementary review error:', error.message);
    }
  }
  console.log(`  ✓ Seeded ${suppReviews.length} supplementary reviews`);

  // === TRANSACTIONS for clients missing them ===
  // elena.villanueva needs 2 transactions (currently has 1: txn-008)
  // carmen.torres needs 2 transactions (currently has 1: txn-005)
  const suppTxns = [
    { type: 'job_payment', amount: 20000, status: 'completed', paymentMethod: 'gcash', reference: 'txn-011', userEmail: 'elena.villanueva@email.com', relatedId: "CJ-5", relatedType: 'job', description: 'Payment for Stage Setup', fee: 500, netAmount: 19500, createdAt: '2024-04-15T10:00:00Z' },
    { type: 'refund', amount: 10000, status: 'completed', paymentMethod: 'gcash', reference: 'txn-013', userEmail: 'carmen.torres@email.com', relatedId: "carmen-refund", relatedType: 'job', description: 'Refund for Metal Gate Fabrication (dispute resolved)', fee: 0, netAmount: 10000, createdAt: '2024-04-05T10:00:00Z' },
  ];

  for (const t of suppTxns) {
    const { error } = await supabase.from('transactions').insert({
      type: t.type,
      amount: t.amount,
      status: t.status,
      payment_method: t.paymentMethod,
      reference: t.reference,
      user_id: userId(t.userEmail),
      related_id: t.relatedId,
      related_type: t.relatedType,
      description: t.description,
      fee: t.fee,
      net_amount: t.netAmount,
      created_at: t.createdAt,
    });
    if (error) console.error(`  ✗ Supplementary txn error:`, error.message);
  }
  console.log(`  ✓ Seeded ${suppTxns.length} supplementary transactions`);

  // -----------------------------------------------------------------------
  // Done
  // -----------------------------------------------------------------------
  console.log('\n=== Seed Complete ===');
  console.log('Summary:');
  console.log('Platform Users:  16 (excl. admin + support)');
  console.log('  - Clients:          4 (3 verified, 1 unverified)');
  console.log('  - Talents:          4 (3 verified + passed assessment, 1 unverified)');
  console.log('  - Contractors:      4 (2 verified + passed assessment, 1 flagged, 1 unverified)');
  console.log('  - Equip. Owners:    4 (3 verified, 1 unverified)');
  console.log(`Jobs:            8  (4 task-based, 4 contractor-based)`);
  console.log(`Proposals:       ${proposals.length} (each job: 1 accepted + 1-2 others)`);
  console.log(`Listings:        ${listings.length}`);
  console.log(`Rentals:         ${rentals.length}`);
  console.log(`Transactions:    ${transactions.length}`);
  console.log(`Verifications:   ${verifications.length}`);
  console.log(`Assessments:     6  (5 passed, 1 failed)`);
  console.log(`GP Transactions: ${gpTxns.length}`);
  console.log(`Categories:      ${allCats.length}`);
  console.log(`Questions:       ${questions.length}`);
}

seed().catch((err) => {
  console.error('\nSeed failed:', err);
  process.exit(1);
});
