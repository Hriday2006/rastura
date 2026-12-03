const tablesService = require('./tables.service');

async function list(req, res, next) {
  try {
    const tables = await tablesService.listTables();
    res.json({ tables });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const table = await tablesService.createTable(req.body);
    res.status(201).json({ table });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const table = await tablesService.updateTable(Number(req.params.id), req.body);
    res.json({ table });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const table = await tablesService.updateTableStatus(
      Number(req.params.id),
      req.body.status,
      req.user
    );
    res.json({ table });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, update, updateStatus };

