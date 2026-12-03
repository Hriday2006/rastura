const reservationsService = require('./reservations.service');

async function listTables(req, res, next) {
  try {
    const tables = await reservationsService.listBookableTables();
    res.json({ tables });
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    const reservations = await reservationsService.listReservations(req.user);
    res.json({ reservations });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const reservation = await reservationsService.createReservation(req.body, req.user);
    res.status(201).json({ reservation });
  } catch (err) {
    next(err);
  }
}

async function cancel(req, res, next) {
  try {
    const reservation = await reservationsService.cancelReservation(
      Number(req.params.id),
      req.user
    );
    res.json({ reservation });
  } catch (err) {
    next(err);
  }
}

module.exports = { listTables, list, create, cancel };

