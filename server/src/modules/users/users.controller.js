const usersService = require('./users.service');

async function list(req, res, next) {
  try {
    const users = await usersService.listUsers(req.query.role);
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const user = await usersService.createStaff(req.body);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    const user = await usersService.updateUser(id, req.body, req.user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, update };

