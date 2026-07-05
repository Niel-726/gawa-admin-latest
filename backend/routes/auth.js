const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/auth');
const { validate, schemas } = require('../middleware/validate');

router.post('/login', validate(schemas.login), ctrl.login);
router.post('/request-reset', ctrl.requestPasswordReset);
router.post('/reset-password', ctrl.resetPassword);

module.exports = router;
