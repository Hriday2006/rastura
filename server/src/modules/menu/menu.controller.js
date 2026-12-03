const menuService = require('./menu.service');

async function list(req, res, next) {
  try {
    const items = await menuService.listMenu({ category: req.query.category });
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const item = await menuService.createItem(req.body);
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const item = await menuService.updateItem(Number(req.params.id), req.body);
    res.json({ item });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const result = await menuService.softDeleteItem(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function updateAvailability(req, res, next) {
  try {
    const item = await menuService.setAvailability(
      Number(req.params.id),
      req.body.is_available
    );
    res.json({ item });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, update, remove, updateAvailability };

