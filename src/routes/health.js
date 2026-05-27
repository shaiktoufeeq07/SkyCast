const express = require('express');
const router = express.Router();

const startTime = Date.now();

router.get('/', (req, res) => {
  const uptime = Math.floor((Date.now() - startTime) / 1000);
  res.json({
    status: 'ok',
    service: 'skycast-api',
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptime: `${uptime}s`,
    timestamp: new Date().toISOString()
  });
});

router.get('/ready', (req, res) => {
  const hasApiKey = !!(process.env.OPENWEATHER_API_KEY &&
    process.env.OPENWEATHER_API_KEY !== 'your_api_key_here');

  if (!hasApiKey) {
    return res.status(503).json({
      status: 'not ready',
      reason: 'OPENWEATHER_API_KEY not configured'
    });
  }

  res.json({ status: 'ready' });
});

module.exports = router;
