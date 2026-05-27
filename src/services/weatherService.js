const axios = require('axios');
const NodeCache = require('node-cache');

const cache = new NodeCache({ stdTTL: 600, checkperiod: 120 }); // 10-min cache

const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const GEO_URL = 'https://api.openweathermap.org/geo/1.0';

const getApiKey = () => {
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key || key === 'your_api_key_here') {
    throw new Error('OPENWEATHER_API_KEY is not configured');
  }
  return key;
};

/**
 * Fetch current weather for a city
 */
const getCurrentWeather = async (city, units = 'metric') => {
  const cacheKey = `current_${city}_${units}`;
  const cached = cache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  const apiKey = getApiKey();
  const response = await axios.get(`${BASE_URL}/weather`, {
    params: { q: city, appid: apiKey, units },
    timeout: 8000
  });

  const data = transformCurrentWeather(response.data, units);
  cache.set(cacheKey, data);
  return { ...data, cached: false };
};

/**
 * Fetch 5-day forecast for a city
 */
const getForecast = async (city, units = 'metric') => {
  const cacheKey = `forecast_${city}_${units}`;
  const cached = cache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  const apiKey = getApiKey();
  const response = await axios.get(`${BASE_URL}/forecast`, {
    params: { q: city, appid: apiKey, units, cnt: 40 },
    timeout: 8000
  });

  const data = transformForecast(response.data, units);
  cache.set(cacheKey, data);
  return { ...data, cached: false };
};

/**
 * Fetch weather by coordinates
 */
const getWeatherByCoords = async (lat, lon, units = 'metric') => {
  const cacheKey = `coords_${lat}_${lon}_${units}`;
  const cached = cache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  const apiKey = getApiKey();
  const response = await axios.get(`${BASE_URL}/weather`, {
    params: { lat, lon, appid: apiKey, units },
    timeout: 8000
  });

  const data = transformCurrentWeather(response.data, units);
  cache.set(cacheKey, data);
  return { ...data, cached: false };
};

/**
 * Search cities by name
 */
const searchCities = async (query) => {
  if (!query || query.length < 2) return [];

  const cacheKey = `search_${query.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const apiKey = getApiKey();
  const response = await axios.get(`${GEO_URL}/direct`, {
    params: { q: query, limit: 5, appid: apiKey },
    timeout: 8000
  });

  const results = response.data.map(item => ({
    name: item.name,
    country: item.country,
    state: item.state || null,
    lat: item.lat,
    lon: item.lon,
    displayName: [item.name, item.state, item.country].filter(Boolean).join(', ')
  }));

  cache.set(cacheKey, results, 3600);
  return results;
};

/**
 * Get cache statistics
 */
const getCacheStats = () => cache.getStats();

/**
 * Clear all cached entries
 */
const clearCache = () => cache.flushAll();

// --- Transformers ---

const transformCurrentWeather = (raw, units) => {
  const unitSymbol = units === 'imperial' ? '°F' : '°C';
  const windUnit = units === 'imperial' ? 'mph' : 'm/s';
  return {
    city: raw.name,
    country: raw.sys.country,
    coordinates: { lat: raw.coord.lat, lon: raw.coord.lon },
    temperature: {
      current: Math.round(raw.main.temp),
      feelsLike: Math.round(raw.main.feels_like),
      min: Math.round(raw.main.temp_min),
      max: Math.round(raw.main.temp_max),
      unit: unitSymbol
    },
    weather: {
      description: raw.weather[0].description,
      icon: raw.weather[0].icon,
      main: raw.weather[0].main
    },
    humidity: raw.main.humidity,
    pressure: raw.main.pressure,
    visibility: raw.visibility ? Math.round(raw.visibility / 1000) : null,
    wind: {
      speed: raw.wind.speed,
      direction: raw.wind.deg,
      unit: windUnit
    },
    clouds: raw.clouds.all,
    sunrise: new Date(raw.sys.sunrise * 1000).toISOString(),
    sunset: new Date(raw.sys.sunset * 1000).toISOString(),
    timezone: raw.timezone,
    updatedAt: new Date().toISOString()
  };
};

const transformForecast = (raw, units) => {
  const unitSymbol = units === 'imperial' ? '°F' : '°C';

  // Group by day
  const days = {};
  raw.list.forEach(item => {
    const date = item.dt_txt.split(' ')[0];
    if (!days[date]) days[date] = [];
    days[date].push(item);
  });

  const forecast = Object.entries(days).slice(0, 5).map(([date, items]) => {
    const temps = items.map(i => i.main.temp);
    const noon = items.find(i => i.dt_txt.includes('12:00:00')) || items[Math.floor(items.length / 2)];
    return {
      date,
      temperature: {
        min: Math.round(Math.min(...temps)),
        max: Math.round(Math.max(...temps)),
        unit: unitSymbol
      },
      weather: {
        description: noon.weather[0].description,
        icon: noon.weather[0].icon,
        main: noon.weather[0].main
      },
      humidity: Math.round(items.reduce((s, i) => s + i.main.humidity, 0) / items.length),
      wind: {
        speed: Math.round(noon.wind.speed * 10) / 10,
        unit: units === 'imperial' ? 'mph' : 'm/s'
      },
      precipitation: Math.round(items.reduce((s, i) => s + (i.pop || 0), 0) / items.length * 100)
    };
  });

  return {
    city: raw.city.name,
    country: raw.city.country,
    forecast,
    updatedAt: new Date().toISOString()
  };
};

module.exports = {
  getCurrentWeather,
  getForecast,
  getWeatherByCoords,
  searchCities,
  getCacheStats,
  clearCache
};
