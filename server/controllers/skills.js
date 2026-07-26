const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

const VALID_ENTITY_TYPES = ['profile', 'job', 'listing'];

async function listSkills(req, res) {
  const { data, error } = await supabase.from('skills').select('*').order('skill_name', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });
  res.json({ data: (data || []).map(toCamelCase) });
}

async function getSkillById(req, res) {
  const { data, error } = await supabase.from('skills').select('*').eq('skill_id', req.params.id).single();
  if (error || !data) return res.status(404).json({ error: 'Skill not found' });
  res.json({ data: toCamelCase(data) });
}

async function createSkill(req, res) {
  const { skillName } = req.body;
  if (!skillName || !skillName.trim()) return res.status(400).json({ error: 'skillName is required' });

  const { data, error } = await supabase.from('skills').insert({ skill_name: skillName.trim() }).select().single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Skill already exists' });
    return res.status(500).json({ error: error.message });
  }
  res.status(201).json({ data: toCamelCase(data) });
}

async function updateSkill(req, res) {
  const { skillName } = req.body;
  if (!skillName || !skillName.trim()) return res.status(400).json({ error: 'skillName is required' });

  const { data, error } = await supabase.from('skills').update({ skill_name: skillName.trim() }).eq('skill_id', req.params.id).select().single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Skill name already exists' });
    if (!data) return res.status(404).json({ error: 'Skill not found' });
    return res.status(500).json({ error: error.message });
  }
  res.json({ data: toCamelCase(data) });
}

async function deleteSkill(req, res) {
  const { error } = await supabase.from('skills').delete().eq('skill_id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Skill deleted' });
}

async function listEntitySkills(req, res) {
  const { entityType, entityId } = req.params;
  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    return res.status(400).json({ error: `Invalid entity type. Must be one of: ${VALID_ENTITY_TYPES.join(', ')}` });
  }

  const { data, error } = await supabase
    .from('entity_skills')
    .select('*, skills(skill_name)')
    .eq('entity_id', entityId)
    .eq('entity_type', entityType);

  if (error) return res.status(500).json({ error: error.message });
  res.json({
    data: (data || []).map(s => ({
      ...toCamelCase(s),
      skillName: s.skills?.skill_name,
    })),
  });
}

async function assignEntitySkill(req, res) {
  const { entityType, entityId } = req.params;
  const { skillId } = req.body;

  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    return res.status(400).json({ error: `Invalid entity type. Must be one of: ${VALID_ENTITY_TYPES.join(', ')}` });
  }
  if (!skillId) return res.status(400).json({ error: 'skillId is required' });

  const { data, error } = await supabase
    .from('entity_skills')
    .insert({ entity_id: entityId, entity_type: entityType, skill_id: skillId })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Entity already has this skill' });
    return res.status(500).json({ error: error.message });
  }
  res.status(201).json({ data: toCamelCase(data) });
}

async function removeEntitySkill(req, res) {
  const { entityType, entityId, skillId } = req.params;

  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    return res.status(400).json({ error: `Invalid entity type. Must be one of: ${VALID_ENTITY_TYPES.join(', ')}` });
  }

  const { error } = await supabase
    .from('entity_skills')
    .delete()
    .eq('entity_id', entityId)
    .eq('entity_type', entityType)
    .eq('skill_id', skillId);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Skill removed from entity' });
}

module.exports = {
  listSkills, getSkillById, createSkill, updateSkill, deleteSkill,
  listEntitySkills, assignEntitySkill, removeEntitySkill,
};
