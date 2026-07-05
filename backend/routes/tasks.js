const express = require('express');
const router = express.Router({ mergeParams: true });
const ctrl = require('../controllers/tasks');
const { authenticate } = require('../middleware/auth');
const { authorize, ROLES } = require('../middleware/roles');

router.get('/', authenticate, ctrl.listTasks);
router.post('/', authenticate, authorize(ROLES.ADMIN, ROLES.CUSTOMER_SUPPORT), ctrl.createTask);
router.put('/:id', authenticate, authorize(ROLES.ADMIN, ROLES.CUSTOMER_SUPPORT), ctrl.updateTask);
router.patch('/:id/status', authenticate, authorize(ROLES.ADMIN, ROLES.CUSTOMER_SUPPORT), ctrl.updateTaskStatus);
router.delete('/:id', authenticate, authorize(ROLES.ADMIN), ctrl.deleteTask);

module.exports = router;
