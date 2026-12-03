const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./menu.controller');

const router = express.Router();

const createMenuSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  price: z.number().nonnegative(),
  is_available: z.boolean().optional(),
});

const updateMenuSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  price: z.number().nonnegative().optional(),
  is_available: z.boolean().optional(),
});

const availabilitySchema = z.object({
  is_available: z.boolean(),
});

router.get('/', controller.list);
router.post('/', authenticate, authorize('ADMIN'), validate(createMenuSchema), controller.create);
router.patch('/:id', authenticate, authorize('ADMIN'), validate(updateMenuSchema), controller.update);
router.delete('/:id', authenticate, authorize('ADMIN'), controller.remove);
router.patch(
  '/:id/availability',
  authenticate,
  authorize('ADMIN', 'CHEF'),
  validate(availabilitySchema),
  controller.updateAvailability
);

module.exports = router;

