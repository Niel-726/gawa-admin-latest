const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/assessments');

router.get('/', ctrl.listAssessments);
router.get('/:id', ctrl.getAssessmentById);
router.post('/', ctrl.createAssessment);
router.put('/:id', ctrl.updateAssessment);
router.get('/:id/responses', ctrl.getResponsesByAssessment);
router.post('/:id/responses', ctrl.addResponse);

module.exports = router;
