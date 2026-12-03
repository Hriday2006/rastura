const jwt = require('jsonwebtoken');
const env = require('../config/env');

function authenticate(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Login required' });
  }
  try {
    req.user = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }); // { id, role }
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }
  return next();
};

module.exports = { authenticate, authorize };

