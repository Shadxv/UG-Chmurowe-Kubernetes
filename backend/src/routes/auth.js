const express = require('express');
const router = express.Router();
const { passport } = require('../middleware/auth');

router.get('/google', passport.authenticate('google', {
  scope: ['profile', 'email']
}));

router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: '/login' }),
  (req, res) => {
    res.redirect(process.env.FRONTEND_URL || '/');
  }
);

router.get('/me', (req, res) => {
  if (req.isAuthenticated()) {
    res.json({
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    });
  } else {
    res.status(401).json({ error: 'Not authenticated' });
  }
});

router.post('/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.json({ message: 'Logged out' });
  });
});

router.get('/oauth-info', (req, res) => {
  res.json({
    provider: 'Google OAuth 2.0',
    flow: 'Authorization Code with PKCE',
    pkce_enabled: true,
    pkce_method: 'S256',
    state_enabled: true,
    endpoints: {
      authorize: '/api/auth/google',
      callback: '/api/auth/google/callback',
      user_info: '/api/auth/me',
      logout: '/api/auth/logout'
    },
    security_features: [
      'PKCE (Proof Key for Code Exchange) - prevents authorization code interception',
      'State parameter - prevents CSRF attacks',
      'HTTP-only cookies - prevents XSS token theft',
      'Server-side session storage (Redis)'
    ]
  });
});

module.exports = router;
