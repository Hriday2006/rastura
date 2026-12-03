const env = require('../../config/env');
const authService = require('./auth.service');

const REFRESH_COOKIE_NAME = 'refreshToken';

function cookieOptions(expiresAt) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    expires: expiresAt,
  };
}

async function register(req, res, next) {
  try {
    const { user, accessToken, refresh } = await authService.registerCustomer(req.body);
    res.cookie(REFRESH_COOKIE_NAME, refresh.rawToken, cookieOptions(refresh.expiresAt));
    res.status(201).json({ user, accessToken });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { user, accessToken, refresh } = await authService.login(req.body);
    res.cookie(REFRESH_COOKIE_NAME, refresh.rawToken, cookieOptions(refresh.expiresAt));
    res.json({ user, accessToken });
  } catch (err) {
    next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { user, accessToken, refresh: nextRefresh } = await authService.refreshSession(rawToken);
    res.cookie(REFRESH_COOKIE_NAME, nextRefresh.rawToken, cookieOptions(nextRefresh.expiresAt));
    res.json({ user, accessToken });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logout(rawToken);
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/auth',
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await authService.getMe(req.user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, refresh, logout, me };

