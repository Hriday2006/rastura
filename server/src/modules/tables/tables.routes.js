const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./tables.controller');

const router = express.Router();

const createTableSchema = z.object({
  table_no: z.number().int().positive(),
  capacity: z.number().int().positive(),
  waiter_id: z.number().int().positive().nullable().optional(),
});

const updateTableSchema = z.object({
  capacity: z.number().int().positive().optional(),
  waiter_id: z.number().int().positive().nullable().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['FREE', 'RESERVED', 'OCCUPIED', 'CLEANING']),
});

router.get('/', authenticate, authorize('ADMIN', 'WAITER'), controller.list);
router.post('/', authenticate, authorize('ADMIN'), validate(createTableSchema), controller.create);
router.patch('/:id', authenticate, authorize('ADMIN'), validate(updateTableSchema), controller.update);
router.patch(
  '/:id/status',
  authenticate,
  authorize('ADMIN', 'WAITER'),
  validate(updateStatusSchema),
  controller.updateStatus
);

module.exports = router;

