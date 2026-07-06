const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/assessments');
const attemptCtrl = require('../controllers/assessmentAttempts');
const { authenticate } = require('../middleware/auth');
const { authorize, ROLES } = require('../middleware/roles');

router.get('/', ctrl.listAssessments);
router.get('/:id', ctrl.getAssessmentById);
router.post('/', ctrl.createAssessment);
router.put('/:id', ctrl.updateAssessment);
router.get('/:id/responses', ctrl.getResponsesByAssessment);
router.post('/:id/responses', ctrl.addResponse);

// Assessment retake enforcement (matching the spec endpoints)
router.post('/:id/submit', authenticate, attemptCtrl.submitAttempt);
router.get('/:id/attempts/:userId', authenticate, authorize(ROLES.ADMIN, ROLES.CUSTOMER_SUPPORT), attemptCtrl.getAttemptHistory);

module.exports = router;
