const weatherService = require('../services/weatherService');
const { weatherRequestCounter } = require('../middleware/metrics');

const getCurrentWeather = async (req, res) => {
  try {
    const { city } = req.params;
    const { units = 'metric' } = req.query;

    if (!city || city.trim().length === 0) {
      return res.status(400).json({ error: 'City name is required' });
    }

    if (!['metric', 'imperial', 'standard'].includes(units)) {
      return res.status(400).json({ error: 'Invalid units. Use metric, imperial, or standard' });
    }

    weatherRequestCounter.inc({ type: 'current', status: 'attempt' });
    const data = await weatherService.getCurrentWeather(city.trim(), units);
    weatherRequestCounter.inc({ type: 'current', status: 'success' });

    res.json({ success: true, data });
  } catch (err) {
    weatherRequestCounter.inc({ type: 'current', status: 'error' });
    if (err.response?.status === 404) {
      return res.status(404).json({ error: `City "${req.params.city}" not found` });
    }
    if (err.message.includes('API_KEY')) {
      return res.status(503).json({ error: 'Weather service not configured' });
    }
    console.error('Weather error:', err.message);
    res.status(502).json({ error: 'Failed to fetch weather data' });
  }
};

const getForecast = async (req, res) => {
  try {
    const { city } = req.params;
    const { units = 'metric' } = req.query;

    if (!city || city.trim().length === 0) {
      return res.status(400).json({ error: 'City name is required' });
    }

    weatherRequestCounter.inc({ type: 'forecast', status: 'attempt' });
    const data = await weatherService.getForecast(city.trim(), units);
    weatherRequestCounter.inc({ type: 'forecast', status: 'success' });

    res.json({ success: true, data });
  } catch (err) {
    weatherRequestCounter.inc({ type: 'forecast', status: 'error' });
    if (err.response?.status === 404) {
      return res.status(404).json({ error: `City "${req.params.city}" not found` });
    }
    console.error('Forecast error:', err.message);
    res.status(502).json({ error: 'Failed to fetch forecast data' });
  }
};

const getWeatherByCoords = async (req, res) => {
  try {
    const { lat, lon } = req.query;
    const { units = 'metric' } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({ error: 'lat and lon query parameters are required' });
    }

    const latNum = parseFloat(lat);
    const lonNum = parseFloat(lon);

    if (isNaN(latNum) || isNaN(lonNum)) {
      return res.status(400).json({ error: 'lat and lon must be valid numbers' });
    }

    if (latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) {
      return res.status(400).json({ error: 'Invalid coordinates range' });
    }

    weatherRequestCounter.inc({ type: 'coords', status: 'attempt' });
    const data = await weatherService.getWeatherByCoords(latNum, lonNum, units);
    weatherRequestCounter.inc({ type: 'coords', status: 'success' });

    res.json({ success: true, data });
  } catch (err) {
    weatherRequestCounter.inc({ type: 'coords', status: 'error' });
    console.error('Coords weather error:', err.message);
    res.status(502).json({ error: 'Failed to fetch weather data' });
  }
};

const searchCities = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'Query must be at least 2 characters' });
    }

    const results = await weatherService.searchCities(q.trim());
    res.json({ success: true, results });
  } catch (err) {
    console.error('Search error:', err.message);
    res.status(502).json({ error: 'Failed to search cities' });
  }
};

const getCacheStats = (req, res) => {
  const stats = weatherService.getCacheStats();
  res.json({ success: true, cache: stats });
};

const clearCache = (req, res) => {
  weatherService.clearCache();
  res.json({ success: true, message: 'Cache cleared' });
};

module.exports = {
  getCurrentWeather,
  getForecast,
  getWeatherByCoords,
  searchCities,
  getCacheStats,
  clearCache
};
