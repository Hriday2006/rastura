const shiftsService = require('./shifts.service');

async function list(req, res, next) {
  try {
    const shifts = await shiftsService.listShifts();
    res.json({ shifts });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const shift = await shiftsService.createShift(req.body);
    res.status(201).json({ shift });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create };

