const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function enrichRentals(rentals) {
  if (!rentals || rentals.length === 0) return [];
  const userIds = new Set();
  const listingIds = new Set();
  rentals.forEach(r => {
    if (r.renter_id) userIds.add(r.renter_id);
    if (r.owner_id) userIds.add(r.owner_id);
    if (r.listing_id) listingIds.add(r.listing_id);
  });

  const [userRes, listingRes] = await Promise.all([
    userIds.size > 0 ? supabase.from('profiles').select('id, name').in('id', [...userIds]) : { data: [] },
    listingIds.size > 0 ? supabase.from('listings').select('id, title').in('id', [...listingIds]) : { data: [] },
  ]);

  const userMap = {};
  (userRes.data || []).forEach(u => { userMap[u.id] = u.name; });
  const listingMap = {};
  (listingRes.data || []).forEach(l => { listingMap[l.id] = l.title; });

  return rentals.map(r => ({
    ...toCamelCase(r),
    renterName: userMap[r.renter_id] || r.renter_id,
    ownerName: userMap[r.owner_id] || r.owner_id,
    listingTitle: listingMap[r.listing_id] || r.listing_id,
  }));
}

async function listRentals(req, res) {
  const { page = 1, limit = 20, status, renterId, ownerId, listingId } = req.query;
  const offset = (Math.max(1, +page) - 1) * +limit;

  let query = supabase.from('rentals').select('*', { count: 'exact' });
  if (status) query = query.eq('status', status);
  if (renterId) query = query.eq('renter_id', renterId);
  if (ownerId) query = query.eq('owner_id', ownerId);
  if (listingId) query = query.eq('listing_id', listingId);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + +limit - 1);

  if (error) return res.status(500).json({ error: error.message });
  res.json({
    data: await enrichRentals(data || []),
    pagination: { total: count, page: +page, limit: +limit, totalPages: Math.ceil(count / +limit) },
  });
}

async function getRentalById(req, res) {
  const { data: rental, error } = await supabase
    .from('rentals')
    .select('*, return_records(*)')
    .eq('id', req.params.id)
    .single();

  if (error || !rental) return res.status(404).json({ error: 'Rental not found' });

  const { return_records, ...rest } = rental;
  const enriched = await enrichRentals([rest]);
  const result = { ...enriched[0] };
  if (return_records?.length) {
    const rr = toCamelCase(return_records[0]);
    result.returnRecord = rr;
  }
  res.json({ data: result });
}

async function releaseDeposit(req, res) {
  const { data, error } = await supabase
    .from('rentals')
    .update({ deposit_status: 'returned' })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Rental not found' });
  const enriched = await enrichRentals([data]);
  res.json({ data: enriched[0], message: 'Deposit released' });
}

async function deductDeposit(req, res) {
  const { amount, reason } = req.body;

  const { data, error } = await supabase
    .from('rentals')
    .update({
      deposit_status: 'deducted',
      damage_report: reason || (amount ? `Deposit deducted: ${amount}` : 'Deposit deducted'),
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Rental not found' });
  const enriched = await enrichRentals([data]);
  res.json({ data: enriched[0], message: 'Deposit deducted' });
}

module.exports = { listRentals, getRentalById, releaseDeposit, deductDeposit };
