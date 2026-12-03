const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./users.controller');

const router = express.Router();

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
  role: z.enum(['ADMIN', 'CHEF', 'WAITER']),
  speciality: z.string().trim().max(120).optional().nullable(),
});

const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  is_active: z.boolean().optional(),
  role: z.enum(['ADMIN', 'CHEF', 'WAITER', 'CUSTOMER']).optional(),
  speciality: z.string().trim().max(120).optional().nullable(),
});

router.use(authenticate, authorize('ADMIN'));

router.get('/', controller.list);
router.post('/', validate(createStaffSchema), controller.create);
router.patch('/:id', validate(updateStaffSchema), controller.update);

module.exports = router;

