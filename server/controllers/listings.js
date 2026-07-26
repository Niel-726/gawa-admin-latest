const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function enrichListings(listings) {
  if (!listings || listings.length === 0) return [];
  const userIds = new Set();
  const categoryIds = new Set();
  const listingIds = listings.map(l => l.id);
  listings.forEach(l => {
    if (l.owner_id) userIds.add(l.owner_id);
    if (l.category_id) categoryIds.add(l.category_id);
  });

  const [userRes, catRes, skillsRes] = await Promise.all([
    userIds.size > 0 ? supabase.from('profiles').select('id, name').in('id', [...userIds]) : { data: [] },
    categoryIds.size > 0 ? supabase.from('categories').select('id, name').in('id', [...categoryIds]) : { data: [] },
    listingIds.length > 0 ? supabase.from('entity_skills').select('entity_id, skills(skill_name)').eq('entity_type', 'listing').in('entity_id', listingIds) : { data: [] },
  ]);

  const userMap = {};
  (userRes.data || []).forEach(u => { userMap[u.id] = u.name; });
  const catMap = {};
  (catRes.data || []).forEach(c => { catMap[c.id] = c.name; });
  const skillsByListing = {};
  (skillsRes.data || []).forEach(es => {
    if (!skillsByListing[es.entity_id]) skillsByListing[es.entity_id] = [];
    if (es.skills?.skill_name) skillsByListing[es.entity_id].push(es.skills.skill_name);
  });

  return listings.map(l => ({
    ...toCamelCase(l),
    ownerName: userMap[l.owner_id] || l.owner_id,
    category: catMap[l.category_id] || l.category_id,
    skills: skillsByListing[l.id] || [],
  }));
}

async function listListings(req, res) {
  const { page = 1, limit = 20, status, ownerId, search } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  let query = supabase.from('listings').select('*', { count: 'exact' });
  if (status) query = query.eq('status', status);
  if (ownerId) query = query.eq('owner_id', ownerId);
  if (search) query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });
  res.json({
    data: await enrichListings(data || []),
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

async function getListingById(req, res) {
  const { data: listing, error } = await supabase
    .from('listings')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !listing) return res.status(404).json({ error: 'Listing not found' });

  const enriched = await enrichListings([listing]);
  res.json({ data: enriched[0] });
}

async function flagListing(req, res) {
  const { data: listing, error: fetchErr } = await supabase
    .from('listings')
    .select('flags')
    .eq('id', req.params.id)
    .single();

  if (fetchErr || !listing) return res.status(404).json({ error: 'Listing not found' });

  const { data, error } = await supabase
    .from('listings')
    .update({ flags: (listing.flags || 0) + 1, status: 'flagged', updated_at: new Date().toISOString() })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: toCamelCase(data), message: 'Listing flagged' });
}

async function removeListing(req, res) {
  const { error } = await supabase.from('listings').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Listing removed' });
}

module.exports = { listListings, getListingById, flagListing, removeListing };
