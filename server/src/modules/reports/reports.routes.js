const express = require('express');
const { authenticate, authorize } = require('../../middleware/auth');
const controller = require('./reports.controller');

const router = express.Router();

router.get('/sales', authenticate, authorize('ADMIN'), controller.sales);

module.exports = router;

