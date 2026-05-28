const express = require('express');
const router = express.Router();
const sequelize = require('../config/database');
const redis = require('../config/redis');

router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.get('/ready', async (req, res) => {
  const checks = {
    db: 'disconnected',
    redis: 'disconnected'
  };

  try {
    await sequelize.authenticate();
    checks.db = 'connected';
  } catch (err) {
    console.error('DB health check failed:', err.message);
  }

  try {
    const pong = await redis.ping();
    if (pong === 'PONG') {
      checks.redis = 'connected';
    }
  } catch (err) {
    console.error('Redis health check failed:', err.message);
  }

  const allHealthy = checks.db === 'connected' && checks.redis === 'connected';

  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? 'ready' : 'not ready',
    ...checks
  });
});

module.exports = router;
