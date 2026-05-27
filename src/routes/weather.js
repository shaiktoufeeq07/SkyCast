const express = require('express');
const router = express.Router();
const controller = require('../controllers/weatherController');

/**
 * @route   GET /api/weather/current/:city
 * @desc    Get current weather for a city
 * @query   units - metric | imperial | standard (default: metric)
 */
router.get('/current/:city', controller.getCurrentWeather);

/**
 * @route   GET /api/weather/forecast/:city
 * @desc    Get 5-day forecast for a city
 * @query   units - metric | imperial | standard (default: metric)
 */
router.get('/forecast/:city', controller.getForecast);

/**
 * @route   GET /api/weather/coords
 * @desc    Get weather by coordinates
 * @query   lat, lon, units
 */
router.get('/coords', controller.getWeatherByCoords);

/**
 * @route   GET /api/weather/search
 * @desc    Search for cities by name
 * @query   q - search query (min 2 chars)
 */
router.get('/search', controller.searchCities);

/**
 * @route   GET /api/weather/cache/stats
 * @desc    Get cache statistics
 */
router.get('/cache/stats', controller.getCacheStats);

/**
 * @route   DELETE /api/weather/cache
 * @desc    Clear the cache
 */
router.delete('/cache', controller.clearCache);

module.exports = router;
