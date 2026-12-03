const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./orders.controller');

const router = express.Router();

const createOrderSchema = z
  .object({
    table_id: z.number().int().positive().optional(),
    table_no: z.number().int().positive().optional(),
    customer_id: z.number().int().positive().nullable().optional(),
    items: z
      .array(
        z.object({
          menu_item_id: z.number().int().positive(),
          quantity: z.number().int().positive().max(99),
        })
      )
      .min(1),
  })
  .refine((data) => data.table_id !== undefined || data.table_no !== undefined, {
    message: 'table_id or table_no is required',
  });

const updateStatusSchema = z.object({
  status: z.enum([
    'PLACED',
    'ACCEPTED',
    'COOKING',
    'READY',
    'SERVED',
    'PAID',
    'CANCELLED',
  ]),
});

router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize('ADMIN', 'WAITER', 'CUSTOMER'),
  validate(createOrderSchema),
  controller.create
);
router.patch('/:id/status', validate(updateStatusSchema), controller.updateStatus);

module.exports = router;

