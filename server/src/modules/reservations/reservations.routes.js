const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./reservations.controller');

const router = express.Router();

const createReservationSchema = z.object({
  table_id: z.number().int().positive(),
  customer_id: z.number().int().positive().optional(),
  starts_at: z.string().min(1),
  ends_at: z.string().min(1),
});

router.use(authenticate, authorize('ADMIN', 'WAITER', 'CUSTOMER'));
router.get('/tables', controller.listTables);
router.get('/', controller.list);
router.post('/', validate(createReservationSchema), controller.create);
router.patch('/:id/cancel', controller.cancel);

module.exports = router;

