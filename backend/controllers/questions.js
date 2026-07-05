const supabase = require('../db/supabase');
const { toCamelCase } = require('../utilities/helpers');

async function listQuestions(req, res) {
  const { categoryId } = req.query;
  let query = supabase.from('questions').select('*');
  if (categoryId) query = query.eq('category_id', categoryId);

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  // Map text -> question so frontend can read q.question consistently
  res.json({ data: (data || []).map(q => ({
    ...toCamelCase(q),
    question: q.text,
  })) });
}

async function getQuestionById(req, res) {
  const { data: q, error } = await supabase
    .from('questions')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !q) return res.status(404).json({ error: 'Question not found' });
  res.json({ data: { ...toCamelCase(q), question: q.text } });
}

async function createQuestion(req, res) {
  const { categoryId, text, type, points, options, correctAnswer, difficulty } = req.body;
  if (!categoryId || !text) return res.status(400).json({ error: 'categoryId and text are required' });

  const { data, error } = await supabase
    .from('questions')
    .insert({
      category_id: categoryId,
      text: text.trim(),
      type: type || 'multiple_choice',
      points: points || 5,
      options: options || [],
      correct_answer: correctAnswer || null,
      is_active: true,
    })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ data: { ...toCamelCase(data), question: data.text } });
}

async function updateQuestion(req, res) {
  const { categoryId, text, type, points, options, correctAnswer, difficulty, isActive } = req.body;
  if (!text && !type && points === undefined && !options && !correctAnswer && !categoryId && isActive === undefined) {
    return res.status(400).json({ error: 'At least one field to update is required' });
  }

  const updates = {};
  if (categoryId) updates.category_id = categoryId;
  if (text) updates.text = text.trim();
  if (type) updates.type = type;
  if (points !== undefined) updates.points = points;
  if (options) updates.options = options;
  if (correctAnswer !== undefined) updates.correct_answer = correctAnswer;
  if (isActive !== undefined) updates.is_active = isActive;

  const { data, error } = await supabase
    .from('questions')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error || !data) return res.status(404).json({ error: 'Question not found' });
  res.json({ data: { ...toCamelCase(data), question: data.text } });
}

async function deleteQuestion(req, res) {
  const { error } = await supabase.from('questions').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Question deleted' });
}

module.exports = { listQuestions, getQuestionById, createQuestion, updateQuestion, deleteQuestion };
