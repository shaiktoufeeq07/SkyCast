const client = require('prom-client');

// Collect default Node.js metrics (CPU, memory, event loop, etc.)
client.collectDefaultMetrics({ prefix: 'skycast_' });

// HTTP request duration histogram
const httpDuration = new client.Histogram({
  name: 'skycast_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5]
});

// HTTP request counter
const httpCounter = new client.Counter({
  name: 'skycast_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code']
});

// Weather API request counter
const weatherRequestCounter = new client.Counter({
  name: 'skycast_weather_requests_total',
  help: 'Total number of weather API requests',
  labelNames: ['type', 'status']
});

// Cache hit/miss gauge
const cacheHitGauge = new client.Gauge({
  name: 'skycast_cache_hits_total',
  help: 'Total cache hits vs misses',
  labelNames: ['result']
});

// Active connections gauge
const activeConnections = new client.Gauge({
  name: 'skycast_active_connections',
  help: 'Number of active HTTP connections'
});

// Middleware: measure HTTP request duration
const httpRequestDuration = (req, res, next) => {
  const end = httpDuration.startTimer();
  const start = Date.now();
  activeConnections.inc();

  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    const labels = {
      method: req.method,
      route,
      status_code: res.statusCode
    };
    end(labels);
    httpCounter.inc(labels);
    activeConnections.dec();
  });

  next();
};

// Middleware: count requests
const httpRequestCounter = (req, res, next) => {
  next();
};

module.exports = {
  httpRequestDuration,
  httpRequestCounter,
  weatherRequestCounter,
  cacheHitGauge,
  activeConnections
};
