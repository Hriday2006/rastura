const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../db/pool');

let ioInstance = null;

function initSockets(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.split(' ')[1];

    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const payload = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
      });
      socket.user = { id: payload.id, role: payload.role };
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  ioInstance.on('connection', async (socket) => {
    const { id, role } = socket.user;
    socket.join('all');
    socket.join(`role:${role}`);
    socket.join(`user:${id}`);

    // Automatically subscribe customer/waiter/admin to their active order rooms
    try {
      if (role === 'CUSTOMER') {
        const res = await db.query(
          `SELECT id FROM orders WHERE customer_id = $1 AND status NOT IN ('PAID','CANCELLED')`,
          [id]
        );
        for (const row of res.rows) {
          socket.join(`order:${row.id}`);
        }
      }
    } catch {
      // ignore if DB unavailable during test handshake
    }

    socket.on('order:subscribe', async (orderId) => {
      const numericId = Number(orderId);
      if (!Number.isInteger(numericId) || numericId <= 0) return;

      if (role === 'ADMIN' || role === 'CHEF') {
        socket.join(`order:${numericId}`);
        return;
      }

      try {
        const res = await db.query(
          `SELECT o.id, o.customer_id, COALESCE(o.waiter_id, dt.waiter_id) AS waiter_id
           FROM orders o
           JOIN dining_tables dt ON dt.id = o.table_id
           WHERE o.id = $1`,
          [numericId]
        );
        const order = res.rows[0];
        if (!order) return;
        if (role === 'CUSTOMER' && order.customer_id === id) {
          socket.join(`order:${numericId}`);
        } else if (role === 'WAITER' && order.waiter_id === id) {
          socket.join(`order:${numericId}`);
        }
      } catch {
        // ignore lookup errors
      }
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitToRooms(rooms, event, payload) {
  if (!ioInstance) return;
  const list = Array.isArray(rooms) ? rooms : [rooms];
  for (const room of list) {
    if (room) {
      ioInstance.to(room).emit(event, payload);
    }
  }
}

module.exports = { initSockets, getIO, emitToRooms };

