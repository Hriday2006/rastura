const ordersService = require('./orders.service');

async function list(req, res, next) {
  try {
    const orders = await ordersService.listOrders(req.user);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
}

async function getOne(req, res, next) {
  try {
    const order = await ordersService.getOrderById(Number(req.params.id), req.user);
    res.json({ order });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const order = await ordersService.placeOrder(req.body, req.user);
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const order = await ordersService.updateOrderStatus(
      Number(req.params.id),
      req.body.status,
      req.user
    );
    res.json({ order });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, getOne, create, updateStatus };

