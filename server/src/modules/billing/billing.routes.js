const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./billing.controller');

const router = express.Router();

const paymentSchema = z.object({
  amount: z.number().positive(),
  method: z.enum(['CASH', 'CARD', 'UPI']),
});

router.get(
  '/:id/bill',
  authenticate,
  authorize('ADMIN', 'WAITER', 'CUSTOMER'),
  controller.getBill
);

router.post(
  '/:id/payments',
  authenticate,
  authorize('ADMIN', 'WAITER'),
  validate(paymentSchema),
  controller.recordPayment
);

module.exports = router;

