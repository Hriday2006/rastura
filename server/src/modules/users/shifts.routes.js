const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const controller = require('./shifts.controller');

const router = express.Router();

const createShiftSchema = z.object({
  user_id: z.number().int().positive(),
  starts_at: z.string().min(1),
  ends_at: z.string().min(1),
});

router.use(authenticate, authorize('ADMIN'));
router.get('/', controller.list);
router.post('/', validate(createShiftSchema), controller.create);

module.exports = router;

