const billingService = require('./billing.service');

async function getBill(req, res, next) {
  try {
    const bill = await billingService.getBill(Number(req.params.id), req.user);
    res.json({ bill });
  } catch (err) {
    next(err);
  }
}

async function recordPayment(req, res, next) {
  try {
    const result = await billingService.recordPayment(
      Number(req.params.id),
      req.body,
      req.user
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { getBill, recordPayment };

