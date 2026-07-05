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

  // Define all seed users (referenced by reset AND auth creation)
  const allUsers = [
    { email: 'miguel.santos@gawa.ph', password: 'admin123', name: 'Miguel Santos', role: 'admin' },
    { email: 'angela.cruz@gawa.ph', password: 'support123', name: 'Angela Cruz', role: 'customer_support' },
    { email: 'juan.delacruz@email.com', password: 'test123', name: 'Juan Dela Cruz', role: 'client' },
    { email: 'maria.santos@email.com', password: 'test123', name: 'Maria Santos', role: 'talent' },
    { email: 'pedro.reyes@email.com', password: 'test123', name: 'Pedro Reyes', role: 'contractor' },
    { email: 'ana.gonzales@email.com', password: 'test123', name: 'Ana Gonzales', role: 'equipment_owner' },
    { email: 'carlos.mendoza@email.com', password: 'test123', name: 'Carlos Mendoza', role: 'talent' },
    { email: 'elena.villanueva@email.com', password: 'test123', name: 'Elena Villanueva', role: 'client' },
    { email: 'roberto.lim@email.com', password: 'test123', name: 'Roberto Lim', role: 'contractor' },
    { email: 'isabel.cruz@email.com', password: 'test123', name: 'Isabel Cruz', role: 'equipment_owner' },
    { email: 'antonio.flores@email.com', password: 'test123', name: 'Antonio Flores', role: 'talent' },
    { email: 'sofia.ramirez@email.com', password: 'test123', name: 'Sofia Ramirez', role: 'client' },
    { email: 'jose.rizal3@email.com', password: 'test123', name: 'Jose Rizal III', role: 'contractor' },
    { email: 'luz.garcia@email.com', password: 'test123', name: 'Luzviminda Garcia', role: 'equipment_owner' },
    { email: 'emilio.aguilar@email.com', password: 'test123', name: 'Emilio Aguilar', role: 'talent' },
    { email: 'carmen.torres@email.com', password: 'test123', name: 'Carmen Torres', role: 'client' },
    { email: 'fernando.santiago@email.com', password: 'test123', name: 'Fernando Santiago', role: 'talent' },
    { email: 'ricardo.bautista@email.com', password: 'test123', name: 'Ricardo Bautista', role: 'equipment_owner' },
    { email: 'gloria.macapagal@email.com', password: 'test123', name: 'Gloria Macapagal', role: 'client' },
    { email: 'danilo.fernandez@email.com', password: 'test123', name: 'Danilo Fernandez', role: 'talent' },
  ];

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
    { name: 'Juan Dela Cruz', email: 'juan.delacruz@email.com', phone: '+63 912 345 6789', role: 'client', status: 'verified', verified: true, location: 'Malolos, Bulacan', skills: [], rating: 4.5, totalJobs: 8, galawPoints: 250, flags: 0 },
    { name: 'Maria Santos', email: 'maria.santos@email.com', phone: '+63 917 890 1234', role: 'talent', status: 'verified', verified: true, location: 'Meycauayan, Bulacan', skills: ['Masonry','Tiling'], rating: 4.8, totalJobs: 15, galawPoints: 480, flags: 0 },
    { name: 'Pedro Reyes', email: 'pedro.reyes@email.com', phone: '+63 920 456 7890', role: 'contractor', status: 'flagged', verified: true, location: 'San Jose Del Monte, Bulacan', skills: ['Electrical','Plumbing','Welding'], rating: 4.6, totalJobs: 22, galawPoints: 1200, flags: 1 },
    { name: 'Ana Gonzales', email: 'ana.gonzales@email.com', phone: '+63 915 678 9012', role: 'equipment_owner', status: 'verified', verified: true, location: 'Bocaue, Bulacan', skills: [], rating: 4.3, totalJobs: 5, galawPoints: 890, flags: 0 },
    { name: 'Carlos Mendoza', email: 'carlos.mendoza@email.com', phone: '+63 918 234 5678', role: 'talent', status: 'suspended', verified: true, location: 'Guiguinto, Bulacan', skills: ['Carpentry','Rigging'], rating: 3.9, totalJobs: 7, galawPoints: 150, flags: 3 },
    { name: 'Elena Villanueva', email: 'elena.villanueva@email.com', phone: '+63 922 345 6789', role: 'client', status: 'verified', verified: true, location: 'Plaridel, Bulacan', skills: [], rating: 0, totalJobs: 1, galawPoints: 100, flags: 0 },
    { name: 'Roberto Lim', email: 'roberto.lim@email.com', phone: '+63 916 789 0123', role: 'contractor', status: 'unverified', verified: false, location: 'Balagtas, Bulacan', skills: ['Masonry','Plumbing','Electrical'], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0 },
    { name: 'Isabel Cruz', email: 'isabel.cruz@email.com', phone: '+63 919 890 1234', role: 'equipment_owner', status: 'verified', verified: true, location: 'Pulilan, Bulacan', skills: [], rating: 4.7, totalJobs: 12, galawPoints: 2100, flags: 0 },
    { name: 'Antonio Flores', email: 'antonio.flores@email.com', phone: '+63 913 456 7890', role: 'talent', status: 'verified', verified: true, location: 'Calumpit, Bulacan', skills: ['Welding','Metal Fabrication'], rating: 4.1, totalJobs: 9, galawPoints: 320, flags: 0 },
    { name: 'Sofia Ramirez', email: 'sofia.ramirez@email.com', phone: '+63 921 567 8901', role: 'client', status: 'unverified', verified: false, location: 'Hagonoy, Bulacan', skills: [], rating: 0, totalJobs: 0, galawPoints: 0, flags: 2 },
    { name: 'Jose Rizal III', email: 'jose.rizal3@email.com', phone: '+63 914 678 9012', role: 'contractor', status: 'verified', verified: true, location: 'San Miguel, Bulacan', skills: ['Carpentry','Event Setup','Rigging'], rating: 4.9, totalJobs: 31, galawPoints: 3400, flags: 0 },
    { name: 'Luzviminda Garcia', email: 'luz.garcia@email.com', phone: '+63 923 789 0123', role: 'equipment_owner', status: 'flagged', verified: true, location: 'Norzagaray, Bulacan', skills: [], rating: 4.4, totalJobs: 8, galawPoints: 1560, flags: 1 },
    { name: 'Emilio Aguilar', email: 'emilio.aguilar@email.com', phone: '+63 917 890 1234', role: 'talent', status: 'unverified', verified: false, location: 'San Ildefonso, Bulacan', skills: ['Masonry','Tiling','Plumbing'], rating: 0, totalJobs: 0, galawPoints: 0, flags: 0 },
    { name: 'Carmen Torres', email: 'carmen.torres@email.com', phone: '+63 925 901 2345', role: 'client', status: 'verified', verified: true, location: 'Santa Maria, Bulacan', skills: [], rating: 4.2, totalJobs: 6, galawPoints: 410, flags: 0 },
    { name: 'Fernando Santiago', email: 'fernando.santiago@email.com', phone: '+63 918 012 3456', role: 'talent', status: 'archived', verified: true, location: 'Angat, Bulacan', skills: ['Electrical','Welding'], rating: 3.5, totalJobs: 4, galawPoints: 0, flags: 5 },
    { name: 'Ricardo Bautista', email: 'ricardo.bautista@email.com', phone: '+63 916 234 5678', role: 'equipment_owner', status: 'verified', verified: true, location: 'Bustos, Bulacan', skills: [], rating: 4.0, totalJobs: 3, galawPoints: 670, flags: 0 },
    { name: 'Gloria Macapagal', email: 'gloria.macapagal@email.com', phone: '+63 920 345 6789', role: 'client', status: 'verified', verified: true, location: 'Pandi, Bulacan', skills: [], rating: 4.6, totalJobs: 4, galawPoints: 180, flags: 0 },
    { name: 'Danilo Fernandez', email: 'danilo.fernandez@email.com', phone: '+63 913 456 7890', role: 'talent', status: 'verified', verified: true, location: 'San Rafael, Bulacan', skills: ['Carpentry','Event Setup'], rating: 4.4, totalJobs: 11, galawPoints: 530, flags: 0 },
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
    const { error } = await supabase
      .from('profiles')
      .update({
        ...toSnakeCase(p),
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

  // Helper: get user UUID by email or name
  function userId(emailOrName) {
    const found = allProfiles.find(p =>
      p.email === emailOrName || p.name === emailOrName
    );
    if (!found) throw new Error(`User not found: ${emailOrName}`);
    return found.id;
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
  // 4. Seed jobs
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Jobs ---');

  const jobs = [
    { title: 'Masonry Repair', type: 'task-based', description: 'Repair brick wall at residential property', status: 'active', clientEmail: 'juan.delacruz@email.com', budget: 15000, location: 'Malolos, Bulacan', category: 'Masonry', skills: ['Masonry'], deadline: '2024-04-15T17:00:00Z', proposalCount: 3, flags: 0, createdAt: '2024-03-01T08:00:00Z' },
    { title: 'Electrical Rewiring', type: 'contractor-based', description: 'Full electrical rewiring for commercial building', status: 'active', clientEmail: 'elena.villanueva@email.com', budget: 85000, location: 'Meycauayan, Bulacan', category: 'Electrical', skills: ['Electrical'], deadline: '2024-05-01T17:00:00Z', proposalCount: 5, flags: 0, createdAt: '2024-03-10T09:00:00Z' },
    { title: 'Pipe Installation', type: 'task-based', description: 'Install water pipes for new bathroom', status: 'finished', clientEmail: 'juan.delacruz@email.com', budget: 12000, location: 'Guiguinto, Bulacan', category: 'Plumbing', skills: ['Plumbing'], deadline: '2024-03-20T17:00:00Z', proposalCount: 2, flags: 0, createdAt: '2024-03-01T10:00:00Z' },
    { title: 'Custom Cabinets', type: 'task-based', description: 'Build custom kitchen cabinets', status: 'active', clientEmail: 'sofia.ramirez@email.com', budget: 45000, location: 'Hagonoy, Bulacan', category: 'Carpentry', skills: ['Carpentry'], deadline: '2024-05-15T17:00:00Z', proposalCount: 4, flags: 0, createdAt: '2024-03-15T11:00:00Z' },
    { title: 'Metal Gate Fabrication', type: 'contractor-based', description: 'Design and install metal gate', status: 'flagged', clientEmail: 'carmen.torres@email.com', budget: 30000, location: 'Santa Maria, Bulacan', category: 'Welding', skills: ['Welding'], deadline: '2024-04-30T17:00:00Z', proposalCount: 6, flags: 1, createdAt: '2024-03-05T07:00:00Z' },
    { title: 'Floor Tiling', type: 'task-based', description: 'Install ceramic tiles for 100sqm floor', status: 'active', clientEmail: 'gloria.macapagal@email.com', budget: 25000, location: 'Pandi, Bulacan', category: 'Tiling', skills: ['Tiling'], deadline: '2024-05-10T17:00:00Z', proposalCount: 3, flags: 0, createdAt: '2024-04-01T08:00:00Z' },
    { title: 'Stage Setup', type: 'task-based', description: 'Setup stage for town fiesta event', status: 'active', clientEmail: 'elena.villanueva@email.com', budget: 20000, location: 'Plaridel, Bulacan', category: 'Event Setup', skills: ['Event Setup'], deadline: '2024-06-01T12:00:00Z', proposalCount: 2, flags: 0, createdAt: '2024-04-10T09:00:00Z' },
    { title: 'Heavy Equipment Transport', type: 'contractor-based', description: 'Move heavy machinery to construction site', status: 'active', clientEmail: 'carmen.torres@email.com', budget: 60000, location: 'San Miguel, Bulacan', category: 'Rigging', skills: ['Rigging'], deadline: '2024-05-20T17:00:00Z', proposalCount: 4, flags: 0, createdAt: '2024-04-05T10:00:00Z' },
  ];

  // Since jobs reference categories and clients, insert them individually
  const jobIds = {};
  for (const j of jobs) {
    const { data, error } = await supabase
      .from('jobs')
      .insert({
        title: j.title,
        type: j.type,
        description: j.description,
        status: j.status,
        client_id: userId(j.clientEmail),
        budget: j.budget,
        location: j.location,
        category_id: catId(j.category),
        skills: j.skills,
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
      console.log(`  ✓ Job: ${j.title}`);
    }
  }

  // -----------------------------------------------------------------------
  // 5. Seed proposals
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Proposals ---');

  const proposals = [
    { job: 'Masonry Repair', talentEmail: 'maria.santos@email.com', amount: 14000, status: 'accepted', galawPointsUsed: 50, submittedAt: '2024-03-02T09:00:00Z' },
    { job: 'Masonry Repair', talentEmail: 'carlos.mendoza@email.com', amount: 14800, status: 'rejected', galawPointsUsed: 0, submittedAt: '2024-03-03T10:00:00Z' },
    { job: 'Electrical Rewiring', talentEmail: 'antonio.flores@email.com', amount: 80000, status: 'pending', galawPointsUsed: 100, submittedAt: '2024-03-12T08:00:00Z' },
    { job: 'Pipe Installation', talentEmail: 'carlos.mendoza@email.com', amount: 11500, status: 'accepted', galawPointsUsed: 25, submittedAt: '2024-03-02T11:00:00Z' },
    { job: 'Metal Gate Fabrication', talentEmail: 'antonio.flores@email.com', amount: 29000, status: 'pending', galawPointsUsed: 75, submittedAt: '2024-03-06T09:00:00Z' },
    { job: 'Custom Cabinets', talentEmail: 'danilo.fernandez@email.com', amount: 43000, status: 'pending', galawPointsUsed: 50, submittedAt: '2024-03-16T14:00:00Z' },
    { job: 'Heavy Equipment Transport', talentEmail: 'jose.rizal3@email.com', amount: 58000, status: 'pending', galawPointsUsed: 100, submittedAt: '2024-04-06T08:00:00Z' },
  ];

  for (const p of proposals) {
    const { error } = await supabase
      .from('proposals')
      .insert({
        job_id: jobIds[p.job],
        talent_id: userId(p.talentEmail),
        amount: p.amount,
        status: p.status,
        galaw_points_used: p.galawPointsUsed,
        submitted_at: p.submittedAt,
      });
    if (error) console.error(`  ✗ Proposal error:`, error.message);
  }
  console.log(`  ✓ Seeded ${proposals.length} proposals`);

  // -----------------------------------------------------------------------
  // 6. Seed listings
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Listings ---');

  const listings = [
    { title: 'Concrete Mixer', category: 'Construction Equipment', ownerEmail: 'ana.gonzales@email.com', dailyRate: 2500, weeklyRate: 15000, status: 'published', location: 'Bocaue, Bulacan', description: 'Portable concrete mixer in good condition', rentalCount: 3, flags: 0, createdAt: '2024-01-20T08:00:00Z' },
    { title: 'Welding Machine', category: 'Welding Equipment', ownerEmail: 'isabel.cruz@email.com', dailyRate: 1500, weeklyRate: 8000, status: 'published', location: 'Pulilan, Bulacan', description: 'Arc welding machine 220V', rentalCount: 5, flags: 0, createdAt: '2024-02-01T09:00:00Z' },
    { title: '5kW Generator', category: 'Power Equipment', ownerEmail: 'ricardo.bautista@email.com', dailyRate: 3000, weeklyRate: 16000, status: 'published', location: 'Bustos, Bulacan', description: 'Honda 5kW generator, low hours', rentalCount: 2, flags: 0, createdAt: '2024-03-01T10:00:00Z' },
    { title: 'Sound System', category: 'Event Equipment', ownerEmail: 'isabel.cruz@email.com', dailyRate: 5000, weeklyRate: 25000, status: 'flagged', location: 'Pulilan, Bulacan', description: 'Full event sound system', rentalCount: 8, flags: 1, createdAt: '2024-01-15T07:00:00Z' },
    { title: 'Forklift', category: 'Heavy Equipment', ownerEmail: 'luz.garcia@email.com', dailyRate: 8000, weeklyRate: 42000, status: 'published', location: 'Norzagaray, Bulacan', description: 'Toyota forklift 2.5 ton capacity', rentalCount: 1, flags: 0, createdAt: '2024-04-01T11:00:00Z' },
    { title: 'Power Tools Set', category: 'Power Equipment', ownerEmail: 'ana.gonzales@email.com', dailyRate: 1000, weeklyRate: 5000, status: 'published', location: 'Bocaue, Bulacan', description: 'Set of power tools including drill, saw, grinder', rentalCount: 6, flags: 0, createdAt: '2024-02-15T08:00:00Z' },
  ];

  const listingIds = {};
  for (const l of listings) {
    const { data, error } = await supabase
      .from('listings')
      .insert({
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
  // 7. Seed rentals
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Rentals ---');

  const rentals = [
    { listing: 'Concrete Mixer', renterEmail: 'pedro.reyes@email.com', ownerEmail: 'ana.gonzales@email.com', startDate: '2024-03-01T08:00:00Z', endDate: '2024-03-05T17:00:00Z', totalAmount: 10000, status: 'completed', depositAmount: 2500, depositStatus: 'returned', createdAt: '2024-02-28T10:00:00Z' },
    { listing: 'Welding Machine', renterEmail: 'antonio.flores@email.com', ownerEmail: 'isabel.cruz@email.com', startDate: '2024-03-10T08:00:00Z', endDate: '2024-03-15T17:00:00Z', totalAmount: 7500, status: 'completed', depositAmount: 1500, depositStatus: 'held', createdAt: '2024-03-08T09:00:00Z' },
    { listing: '5kW Generator', renterEmail: 'pedro.reyes@email.com', ownerEmail: 'ricardo.bautista@email.com', startDate: '2024-04-01T08:00:00Z', endDate: '2024-04-07T17:00:00Z', totalAmount: 18000, status: 'active', depositAmount: 3000, depositStatus: 'held', createdAt: '2024-03-28T11:00:00Z' },
    { listing: 'Forklift', renterEmail: 'jose.rizal3@email.com', ownerEmail: 'luz.garcia@email.com', startDate: '2024-04-15T08:00:00Z', endDate: '2024-04-20T17:00:00Z', totalAmount: 40000, status: 'active', depositAmount: 8000, depositStatus: 'held', createdAt: '2024-04-12T08:00:00Z' },
    { listing: 'Sound System', renterEmail: 'emilio.aguilar@email.com', ownerEmail: 'isabel.cruz@email.com', startDate: '2024-03-20T08:00:00Z', endDate: '2024-03-22T17:00:00Z', totalAmount: 10000, status: 'cancelled', depositAmount: 5000, depositStatus: 'returned', createdAt: '2024-03-18T10:00:00Z' },
    { listing: 'Power Tools Set', renterEmail: 'jose.rizal3@email.com', ownerEmail: 'ana.gonzales@email.com', startDate: '2024-04-10T08:00:00Z', endDate: '2024-04-14T17:00:00Z', totalAmount: 4000, status: 'active', depositAmount: 1000, depositStatus: 'held', createdAt: '2024-04-08T09:00:00Z' },
    { listing: 'Welding Machine', renterEmail: 'antonio.flores@email.com', ownerEmail: 'isabel.cruz@email.com', startDate: '2024-05-01T08:00:00Z', endDate: '2024-05-05T17:00:00Z', totalAmount: 6000, status: 'pending', depositAmount: 1500, depositStatus: 'held', createdAt: '2024-04-28T10:00:00Z' },
    { listing: 'Concrete Mixer', renterEmail: 'pedro.reyes@email.com', ownerEmail: 'ana.gonzales@email.com', startDate: '2024-02-01T08:00:00Z', endDate: '2024-02-03T17:00:00Z', totalAmount: 5000, status: 'completed', depositAmount: 2500, depositStatus: 'deducted', damageReport: 'Minor crack on mixer drum', createdAt: '2024-01-30T08:00:00Z' },
  ];

  for (const r of rentals) {
    const { error } = await supabase
      .from('rentals')
      .insert({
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
  // 8. Seed transactions
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Transactions ---');

  const transactions = [
    { type: 'job_payment', amount: 15000, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-001', userEmail: 'juan.delacruz@email.com', relatedId: 'job-001', relatedType: 'job', description: 'Payment for Masonry Repair', fee: 375, netAmount: 14625, createdAt: '2024-03-05T10:00:00Z' },
    { type: 'job_payment', amount: 12000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'PAY-002', userEmail: 'juan.delacruz@email.com', relatedId: 'job-003', relatedType: 'job', description: 'Payment for Pipe Installation', fee: 300, netAmount: 11700, createdAt: '2024-03-18T14:00:00Z' },
    { type: 'rental_payment', amount: 10000, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-003', userEmail: 'pedro.reyes@email.com', relatedId: 'rnt-001', relatedType: 'rental', description: 'Payment for Concrete Mixer rental', fee: 250, netAmount: 9750, createdAt: '2024-02-28T10:00:00Z' },
    { type: 'deposit', amount: 2500, status: 'held', paymentMethod: 'gcash', reference: 'DEP-001', userEmail: 'pedro.reyes@email.com', relatedId: 'rnt-001', relatedType: 'rental', description: 'Deposit for Concrete Mixer', fee: 0, netAmount: 2500, createdAt: '2024-02-28T10:00:00Z' },
    { type: 'refund', amount: 10000, status: 'completed', paymentMethod: 'gcash', reference: 'PAY-003-REF', userEmail: 'carmen.torres@email.com', relatedId: 'job-005', relatedType: 'job', description: 'Refund for Metal Gate Fabrication', fee: 0, netAmount: 10000, createdAt: '2024-04-01T09:00:00Z' },
    { type: 'payout', amount: 14000, status: 'pending', paymentMethod: 'bank_transfer', reference: 'PO-001', userEmail: 'maria.santos@email.com', relatedId: 'job-001', relatedType: 'job', description: 'Payout for Masonry Repair', fee: 0, netAmount: 14000, createdAt: '2024-04-05T08:00:00Z' },
    { type: 'galaw_purchase', amount: 450, status: 'completed', paymentMethod: 'gcash', reference: 'GP-001', userEmail: 'maria.santos@email.com', relatedId: 'gp-002', relatedType: 'galaw_pack', description: 'Purchase of Work Pack', fee: 0, netAmount: 450, createdAt: '2024-03-01T09:00:00Z' },
    { type: 'job_payment', amount: 25000, status: 'escrow', paymentMethod: 'gcash', reference: 'PAY-005', userEmail: 'gloria.macapagal@email.com', relatedId: 'job-006', relatedType: 'job', description: 'Payment for Floor Tiling (in escrow)', fee: 625, netAmount: 24375, createdAt: '2024-04-01T08:00:00Z' },
    { type: 'rental_payment', amount: 18000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'PAY-006', userEmail: 'pedro.reyes@email.com', relatedId: 'rnt-003', relatedType: 'rental', description: 'Payment for Generator rental', fee: 450, netAmount: 17550, createdAt: '2024-03-28T11:00:00Z' },
    { type: 'payout', amount: 80000, status: 'completed', paymentMethod: 'bank_transfer', reference: 'PO-002', userEmail: 'pedro.reyes@email.com', relatedId: 'job-002', relatedType: 'job', description: 'Payout for Electrical Rewiring', fee: 0, netAmount: 80000, createdAt: '2024-04-10T10:00:00Z' },
    { type: 'rental_payment', amount: 40000, status: 'pending', paymentMethod: 'gcash', reference: 'PAY-007', userEmail: 'jose.rizal3@email.com', relatedId: 'rnt-005', relatedType: 'rental', description: 'Payment for Forklift rental', fee: 1000, netAmount: 39000, createdAt: '2024-04-12T08:00:00Z' },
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
  // 9. Seed verifications
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Verifications ---');

  const verifications = [
    { userEmail: 'roberto.lim@email.com', type: 'government_id', status: 'pending', submittedAt: '2025-05-02T08:00:00Z' },
    { userEmail: 'sofia.ramirez@email.com', type: 'government_id', status: 'pending', submittedAt: '2025-03-12T12:00:00Z' },
    { userEmail: 'emilio.aguilar@email.com', type: 'professional_license', status: 'pending', submittedAt: '2025-05-16T10:00:00Z' },
    { userEmail: 'elena.villanueva@email.com', type: 'government_id', status: 'approved', reviewerEmail: 'miguel.santos@gawa.ph', reviewedAt: '2025-04-11T09:00:00Z', submittedAt: '2025-04-10T11:00:00Z' },
    { userEmail: 'ana.gonzales@email.com', type: 'business_permit', status: 'approved', reviewerEmail: 'miguel.santos@gawa.ph', reviewedAt: '2024-03-06T10:00:00Z', submittedAt: '2024-03-05T09:00:00Z' },
    { userEmail: 'luz.garcia@email.com', type: 'business_permit', status: 'approved', reviewerEmail: 'angela.cruz@gawa.ph', reviewedAt: '2024-06-13T11:00:00Z', submittedAt: '2024-06-12T08:30:00Z' },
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
  // 10. Seed disputes
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Disputes ---');

  const disputes = [
    { type: 'job_dispute', title: 'Incomplete Masonry Work', description: 'The masonry repair was not completed as agreed', severity: 'high', status: 'under-review', reporterEmail: 'juan.delacruz@email.com', respondentEmail: 'maria.santos@email.com', relatedId: 'job-001', relatedType: 'job', assignedEmail: 'miguel.santos@gawa.ph', createdAt: '2024-03-20T09:00:00Z' },
    { type: 'damage_report', title: 'Damaged Concrete Mixer', description: 'Concrete mixer returned with cracked drum', severity: 'medium', status: 'pending', reporterEmail: 'ana.gonzales@email.com', respondentEmail: 'pedro.reyes@email.com', relatedId: 'rnt-008', relatedType: 'rental', createdAt: '2024-02-04T08:00:00Z' },
    { type: 'fraud_report', title: 'Suspicious Contractor', description: 'Contractor requested advance payment then disappeared', severity: 'critical', status: 'resolved', reporterEmail: 'carmen.torres@email.com', respondentEmail: 'carlos.mendoza@email.com', relatedId: 'job-005', relatedType: 'job', assignedEmail: 'miguel.santos@gawa.ph', resolvedAt: '2024-04-02T10:00:00Z', resolution: 'Refunded client, suspended talent account', createdAt: '2024-03-25T11:00:00Z' },
    { type: 'abuse_report', title: 'Harassment', description: 'Repeated harassment from equipment owner', severity: 'high', status: 'pending', reporterEmail: 'antonio.flores@email.com', respondentEmail: 'isabel.cruz@email.com', createdAt: '2024-03-15T14:00:00Z' },
    { type: 'report', title: 'Faulty Equipment', description: 'Generator broke down during rental period', severity: 'medium', status: 'dismissed', reporterEmail: 'pedro.reyes@email.com', respondentEmail: 'ricardo.bautista@email.com', relatedId: 'rnt-003', relatedType: 'rental', assignedEmail: 'angela.cruz@gawa.ph', resolvedAt: '2024-04-05T09:00:00Z', resolution: 'No evidence of pre-existing fault', createdAt: '2024-04-03T08:00:00Z' },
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
  // 11. Seed reports (shorter: 5 reports)
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Reports ---');

  const reports = [
    { type: 'content_report', reporterEmail: 'juan.delacruz@email.com', targetType: 'job', targetId: 'job-005', title: 'Suspicious Job Posting', description: 'This job seems like a scam', severity: 'high', status: 'pending', createdAt: '2025-03-01T08:00:00Z' },
    { type: 'user_report', reporterEmail: 'antonio.flores@email.com', targetType: 'user', targetId: 'user-005', title: 'Harassing Behavior', description: 'User has been sending threatening messages', severity: 'critical', status: 'under-review', createdAt: '2025-03-05T10:00:00Z' },
    { type: 'content_report', reporterEmail: 'pedro.reyes@email.com', targetType: 'listing', targetId: 'lst-004', title: 'Misleading Listing', description: 'Sound system is not as described', severity: 'medium', status: 'resolved', decision: 'keep', decisionNotes: 'No violation found', resolvedAt: '2025-03-10T09:00:00Z', createdAt: '2025-03-08T11:00:00Z' },
    { type: 'content_report', reporterEmail: 'jose.rizal3@email.com', targetType: 'job', targetId: 'job-008', title: 'Overpriced Job', description: 'Budget seems unreasonably high', severity: 'low', status: 'pending', createdAt: '2025-04-10T14:00:00Z' },
    { type: 'user_report', reporterEmail: 'ana.gonzales@email.com', targetType: 'user', targetId: 'user-010', title: 'Multiple Violations', description: 'User has multiple flags and violations', severity: 'high', status: 'pending', createdAt: '2025-04-15T08:00:00Z' },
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
  // 12. Seed appeals
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Appeals ---');

  const appeals = [
    { userEmail: 'carlos.mendoza@email.com', status: 'pending', suspensionReason: 'Fraudulent activity', filedAt: '2025-03-20T09:00:00Z' },
    { userEmail: 'sofia.ramirez@email.com', status: 'forwarded', suspensionReason: 'Multiple reports', supportRecommendation: 'reinstate', supportNotes: 'User has valid explanations for each report', filedAt: '2025-03-22T10:00:00Z' },
    { userEmail: 'carlos.mendoza@email.com', status: 'decided', suspensionReason: 'Payment dispute', decision: 'reinstate', decisionNotes: 'User has been cooperating', decidedAt: '2025-03-25T11:00:00Z', filedAt: '2025-03-18T08:00:00Z' },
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
  // 13. Seed reviews
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Reviews ---');

  const reviews = [
    { reviewerEmail: 'juan.delacruz@email.com', targetId: 'user-002', targetType: 'talent', rating: 5, text: 'Excellent work, very professional', status: 'published', flags: 0, createdAt: '2024-03-10T08:00:00Z' },
    { reviewerEmail: 'juan.delacruz@email.com', targetId: 'user-005', targetType: 'talent', rating: 4, text: 'Good plumber, completed on time', status: 'published', flags: 0, createdAt: '2024-03-20T09:00:00Z' },
    { reviewerEmail: 'elena.villanueva@email.com', targetId: 'user-009', targetType: 'talent', rating: 5, text: 'Very skilled electrician', status: 'flagged', flags: 1, createdAt: '2024-03-15T10:00:00Z' },
    { reviewerEmail: 'pedro.reyes@email.com', targetId: 'user-004', targetType: 'equipment_owner', rating: 3, text: 'Equipment worked fine, but delivery was late', status: 'published', flags: 0, createdAt: '2024-03-06T11:00:00Z' },
    { reviewerEmail: 'antonio.flores@email.com', targetId: 'user-008', targetType: 'equipment_owner', rating: 2, text: 'Welding machine had issues', status: 'flagged', flags: 2, createdAt: '2024-03-16T09:00:00Z' },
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
  // 14. Seed conversations & messages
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
  // 15. Seed fee configs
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

  // Galaw Points Transactions
  const gpTxns = [
    { userEmail: 'maria.santos@email.com', type: 'purchase', points: 500, amount: 450, pack: 'Work Pack', description: 'Purchase of Work Pack', createdAt: '2024-03-01T09:00:00Z' },
    { userEmail: 'pedro.reyes@email.com', type: 'consumed', points: -50, description: 'Used for proposal on Masonry Repair', createdAt: '2024-03-02T08:00:00Z' },
    { userEmail: 'maria.santos@email.com', type: 'consumed', points: -25, description: 'Used for proposal on Pipe Installation', createdAt: '2024-03-02T10:00:00Z' },
    { userEmail: 'jose.rizal3@email.com', type: 'issued', points: 100, adminEmail: 'miguel.santos@gawa.ph', description: 'Manual issue', createdAt: '2024-04-01T08:00:00Z' },
    { userEmail: 'carlos.mendoza@email.com', type: 'deducted', points: -50, adminEmail: 'angela.cruz@gawa.ph', description: 'Penalty for incomplete job', createdAt: '2024-03-20T09:00:00Z' },
    { userEmail: 'maria.santos@email.com', type: 'purchase', points: 100, amount: 100, pack: 'Starter Pack', description: 'Purchase of Starter Pack', createdAt: '2024-01-15T08:00:00Z' },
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

  const questions = [
    { category: 'Masonry', text: 'What type of mortar is best for brickwork?', type: 'multiple_choice', options: ['Type S', 'Type N', 'Type M', 'All of the above'], correctAnswer: 'Type S', points: 5, isActive: true },
    { category: 'Masonry', text: 'What is the standard brick size in the Philippines?', type: 'multiple_choice', options: ['4" x 8" x 2.5"', '3" x 6" x 2"', '5" x 10" x 3"', '4" x 9" x 3"'], correctAnswer: '4" x 8" x 2.5"', points: 5, isActive: true },
    { category: 'Electrical', text: 'What voltage is standard in Philippine households?', type: 'multiple_choice', options: ['110V', '220V', '240V', '120V'], correctAnswer: '220V', points: 5, isActive: true },
    { category: 'Electrical', text: 'A circuit breaker is designed to protect against:', type: 'multiple_choice', options: ['Overcurrent', 'Low voltage', 'Power surge', 'All of the above'], correctAnswer: 'Overcurrent', points: 5, isActive: true },
    { category: 'Plumbing', text: 'What is the purpose of a P-trap?', type: 'multiple_choice', options: ['Prevent sewer gas from entering', 'Increase water pressure', 'Filter debris', 'Reduce noise'], correctAnswer: 'Prevent sewer gas from entering', points: 5, isActive: true },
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

  // Assessments
  const assessments = [
    { userEmail: 'maria.santos@email.com', category: 'Masonry', status: 'completed', score: 8, totalPoints: 10, startedAt: '2024-03-10T08:00:00Z', completedAt: '2024-03-10T09:00:00Z', responses: [{ questionText: 'What type of mortar is best for brickwork?', answer: 'Type S', isCorrect: true, score: 5 }, { questionText: 'What is the standard brick size in the Philippines?', answer: '4" x 8" x 2.5"', isCorrect: true, score: 5 }] },
    { userEmail: 'carlos.mendoza@email.com', category: 'Plumbing', status: 'completed', score: 5, totalPoints: 5, startedAt: '2024-03-12T10:00:00Z', completedAt: '2024-03-12T10:30:00Z', responses: [{ questionText: 'What is the purpose of a P-trap?', answer: 'Prevent sewer gas from entering', isCorrect: true, score: 5 }] },
    { userEmail: 'antonio.flores@email.com', category: 'Electrical', status: 'in_progress', score: 3, totalPoints: 10, startedAt: '2024-03-15T09:00:00Z', responses: [{ questionText: 'What voltage is standard in Philippine households?', answer: '220V', isCorrect: true, score: 5 }, { questionText: 'A circuit breaker is designed to protect against:', answer: 'Power surge', isCorrect: false, score: 0 }] },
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
    console.log(`  ✓ Assessment for ${a.userEmail} (${a.status})`);
  }

  // -----------------------------------------------------------------------
  // 18. Seed incident logs
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding Incident Logs ---');

  const incidentLogs = [
    { agentEmail: 'miguel.santos@gawa.ph', action: 'SUSPEND_USER', module: 'users', description: 'Suspended user carlos.mendoza@email.com', createdAt: '2024-03-20T09:00:00Z' },
    { agentEmail: 'angela.cruz@gawa.ph', action: 'APPROVE_VERIFICATION', module: 'verifications', description: 'Approved verification for Isabel Cruz', createdAt: '2024-06-13T11:00:00Z' },
    { agentEmail: 'miguel.santos@gawa.ph', action: 'FLAG_JOB', module: 'jobs', description: 'Flagged job Metal Gate Fabrication', createdAt: '2024-03-25T10:00:00Z' },
    { agentEmail: 'angela.cruz@gawa.ph', action: 'RESOLVE_DISPUTE', module: 'disputes', description: 'Resolved dispute #5 (Faulty Equipment)', createdAt: '2024-04-05T09:00:00Z' },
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
  // 19. Seed user incidents
  // -----------------------------------------------------------------------
  console.log('\n--- Seeding User Incidents ---');

  const userIncidents = [
    { type: 'violation', severity: 'high', status: 'open', module: 'jobs', title: 'Incomplete Work', description: 'Worker left job site without completing the work', reporter: 'Juan Dela Cruz', respondentName: 'Maria Santos', createdAt: '2024-03-20T09:00:00Z' },
    { type: 'fraud', severity: 'critical', status: 'investigating', module: 'jobs', title: 'Suspicious Activity', description: 'Requested advance payment then disappeared', reporter: 'Carmen Torres', respondentName: 'Carlos Mendoza', assignedEmail: 'miguel.santos@gawa.ph', createdAt: '2024-03-25T11:00:00Z' },
    { type: 'damage', severity: 'medium', status: 'resolved', module: 'rentals', title: 'Damaged Equipment', description: 'Equipment returned with damage', reporter: 'Ana Gonzales', respondentName: 'Pedro Reyes', resolution: 'Deposit deducted to cover repairs', resolvedAt: '2024-02-10T10:00:00Z', createdAt: '2024-02-04T08:00:00Z' },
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

  const seedTasks = [
    { jobTitle: 'Masonry Repair', name: 'Site inspection and assessment', status: 'completed', milestone: 'Kickoff', createdAt: '2024-03-01T10:00:00Z' },
    { jobTitle: 'Masonry Repair', name: 'Material procurement', status: 'completed', milestone: 'Kickoff', createdAt: '2024-03-02T08:00:00Z' },
    { jobTitle: 'Masonry Repair', name: 'Wall demolition and preparation', status: 'completed', milestone: 'Mid-stage', createdAt: '2024-03-05T08:00:00Z' },
    { jobTitle: 'Masonry Repair', name: 'Brick replacement and mortar work', status: 'completed', milestone: 'Mid-stage', createdAt: '2024-03-08T08:00:00Z' },
    { jobTitle: 'Masonry Repair', name: 'Finishing and clean-up', status: 'in_progress', milestone: 'Completion', createdAt: '2024-03-12T08:00:00Z' },
    { jobTitle: 'Electrical Rewiring', name: 'Initial electrical audit', status: 'completed', milestone: 'Planning', createdAt: '2024-03-12T08:00:00Z' },
    { jobTitle: 'Electrical Rewiring', name: 'Wiring layout design', status: 'in_progress', milestone: 'Planning', createdAt: '2024-03-15T08:00:00Z' },
    { jobTitle: 'Electrical Rewiring', name: 'Install conduits and wiring', status: 'pending', milestone: 'Installation', createdAt: '2024-03-20T08:00:00Z' },
    { jobTitle: 'Electrical Rewiring', name: 'Switch and outlet installation', status: 'pending', milestone: 'Installation', createdAt: '2024-03-25T08:00:00Z' },
    { jobTitle: 'Electrical Rewiring', name: 'Testing and certification', status: 'pending', milestone: 'Completion', createdAt: '2024-04-01T08:00:00Z' },
    { jobTitle: 'Floor Tiling', name: 'Measure and order tiles', status: 'completed', milestone: 'Preparation', createdAt: '2024-04-02T08:00:00Z' },
    { jobTitle: 'Floor Tiling', name: 'Floor leveling and prep', status: 'completed', milestone: 'Preparation', createdAt: '2024-04-05T08:00:00Z' },
    { jobTitle: 'Floor Tiling', name: 'Tile installation', status: 'pending', milestone: 'Installation', createdAt: '2024-04-10T08:00:00Z' },
    { jobTitle: 'Floor Tiling', name: 'Grouting and sealing', status: 'pending', milestone: 'Completion', createdAt: '2024-04-15T08:00:00Z' },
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
  // Done
  // -----------------------------------------------------------------------
  console.log('\n=== Seed Complete ===');
  console.log('Summary:');
  console.log(`  Profiles:     ${allProfiles.length}`);
  console.log(`  Categories:   ${allCats.length}`);
  console.log(`  Jobs:         ${Object.keys(jobIds).length}`);
  console.log(`  Proposals:    ${proposals.length}`);
  console.log(`  Listings:     ${listings.length}`);
  console.log(`  Rentals:      ${rentals.length}`);
  console.log(`  Transactions: ${transactions.length}`);
  console.log(`  Verifications:${verifications.length}`);
  console.log(`  Disputes:     ${disputes.length}`);
  console.log(`  Reports:      ${reports.length}`);
  console.log(`  Appeals:      ${appeals.length}`);
  console.log(`  Reviews:      ${reviews.length}`);
  console.log(`  Packs:        ${packs.length}`);
  console.log(`  Questions:    ${questions.length}`);
}

seed().catch((err) => {
  console.error('\nSeed failed:', err);
  process.exit(1);
});
