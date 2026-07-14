const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/roleProfiles');
const { authenticate } = require('../middleware/auth');
const { authorize, ROLES } = require('../middleware/roles');

router.get('/', authenticate, ctrl.listRoleProfiles);
router.get('/:id', authenticate, ctrl.getRoleProfileById);
router.put('/:id', authenticate, authorize(ROLES.ADMIN), ctrl.updateRoleProfile);

module.exports = router;
