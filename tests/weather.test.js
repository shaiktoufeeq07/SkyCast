const request = require('supertest');
const app = require('../src/app');

// Mock the weather service so tests don't hit real API
jest.mock('../src/services/weatherService');
const weatherService = require('../src/services/weatherService');

const mockCurrentWeather = {
  city: 'London',
  country: 'GB',
  coordinates: { lat: 51.51, lon: -0.13 },
  temperature: { current: 15, feelsLike: 13, min: 10, max: 18, unit: '°C' },
  weather: { description: 'overcast clouds', icon: '04d', main: 'Clouds' },
  humidity: 78,
  pressure: 1012,
  visibility: 10,
  wind: { speed: 4.5, direction: 240, unit: 'm/s' },
  clouds: 90,
  sunrise: '2024-01-01T07:00:00.000Z',
  sunset: '2024-01-01T16:30:00.000Z',
  timezone: 0,
  updatedAt: '2024-01-01T12:00:00.000Z',
  cached: false
};

const mockForecast = {
  city: 'London',
  country: 'GB',
  forecast: [
    {
      date: '2024-01-01',
      temperature: { min: 8, max: 16, unit: '°C' },
      weather: { description: 'light rain', icon: '10d', main: 'Rain' },
      humidity: 80,
      wind: { speed: 5.2, unit: 'm/s' },
      precipitation: 60
    }
  ],
  updatedAt: '2024-01-01T12:00:00.000Z',
  cached: false
};

const mockCacheStats = { hits: 42, misses: 10, keys: 5, ksize: 1000, vsize: 5000 };

describe('Health Endpoints', () => {
  it('GET /health - returns status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('skycast-api');
    expect(res.body).toHaveProperty('uptime');
    expect(res.body).toHaveProperty('timestamp');
  });

  it('GET /health/ready - returns 503 when API key is missing', async () => {
    const original = process.env.OPENWEATHER_API_KEY;
    delete process.env.OPENWEATHER_API_KEY;
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('not ready');
    process.env.OPENWEATHER_API_KEY = original;
  });

  it('GET /health/ready - returns ready when API key is set', async () => {
    process.env.OPENWEATHER_API_KEY = 'test_key_12345';
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
  });
});

describe('Metrics Endpoint', () => {
  it('GET /metrics - returns Prometheus metrics', async () => {
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('skycast_');
    expect(res.text).toContain('http_requests_total');
  });
});

describe('Weather - Current', () => {
  beforeEach(() => {
    weatherService.getCurrentWeather.mockResolvedValue(mockCurrentWeather);
  });

  it('GET /api/weather/current/:city - returns weather data', async () => {
    const res = await request(app).get('/api/weather/current/London');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.city).toBe('London');
    expect(res.body.data.temperature).toBeDefined();
    expect(res.body.data.weather).toBeDefined();
  });

  it('GET /api/weather/current/:city - accepts metric units', async () => {
    const res = await request(app).get('/api/weather/current/London?units=metric');
    expect(res.status).toBe(200);
    expect(weatherService.getCurrentWeather).toHaveBeenCalledWith('London', 'metric');
  });

  it('GET /api/weather/current/:city - accepts imperial units', async () => {
    const res = await request(app).get('/api/weather/current/London?units=imperial');
    expect(res.status).toBe(200);
    expect(weatherService.getCurrentWeather).toHaveBeenCalledWith('London', 'imperial');
  });

  it('GET /api/weather/current/:city - rejects invalid units', async () => {
    const res = await request(app).get('/api/weather/current/London?units=fahrenheit');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid units');
  });

  it('GET /api/weather/current/:city - returns 404 for unknown city', async () => {
    weatherService.getCurrentWeather.mockRejectedValue({
      response: { status: 404 }
    });
    const res = await request(app).get('/api/weather/current/FakeCity12345');
    expect(res.status).toBe(404);
    expect(res.body.error).toContain('not found');
  });

  it('GET /api/weather/current/:city - handles service errors gracefully', async () => {
    weatherService.getCurrentWeather.mockRejectedValue(new Error('Network error'));
    const res = await request(app).get('/api/weather/current/London');
    expect(res.status).toBe(502);
  });
});

describe('Weather - Forecast', () => {
  beforeEach(() => {
    weatherService.getForecast.mockResolvedValue(mockForecast);
  });

  it('GET /api/weather/forecast/:city - returns forecast', async () => {
    const res = await request(app).get('/api/weather/forecast/London');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.forecast).toBeInstanceOf(Array);
    expect(res.body.data.forecast.length).toBeGreaterThan(0);
  });

  it('GET /api/weather/forecast/:city - forecast has correct shape', async () => {
    const res = await request(app).get('/api/weather/forecast/London');
    const day = res.body.data.forecast[0];
    expect(day).toHaveProperty('date');
    expect(day).toHaveProperty('temperature');
    expect(day).toHaveProperty('weather');
    expect(day).toHaveProperty('precipitation');
  });
});

describe('Weather - Coordinates', () => {
  beforeEach(() => {
    weatherService.getWeatherByCoords.mockResolvedValue(mockCurrentWeather);
  });

  it('GET /api/weather/coords - returns weather for valid coords', async () => {
    const res = await request(app).get('/api/weather/coords?lat=51.51&lon=-0.13');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('GET /api/weather/coords - returns 400 when lat/lon missing', async () => {
    const res = await request(app).get('/api/weather/coords');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('lat and lon');
  });

  it('GET /api/weather/coords - returns 400 for invalid coordinate range', async () => {
    const res = await request(app).get('/api/weather/coords?lat=999&lon=0');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid coordinates');
  });

  it('GET /api/weather/coords - returns 400 for non-numeric coords', async () => {
    const res = await request(app).get('/api/weather/coords?lat=abc&lon=def');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('valid numbers');
  });
});

describe('Weather - City Search', () => {
  beforeEach(() => {
    weatherService.searchCities.mockResolvedValue([
      { name: 'London', country: 'GB', state: 'England', lat: 51.51, lon: -0.13, displayName: 'London, England, GB' }
    ]);
  });

  it('GET /api/weather/search - returns results for valid query', async () => {
    const res = await request(app).get('/api/weather/search?q=London');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.results).toBeInstanceOf(Array);
  });

  it('GET /api/weather/search - returns 400 for short query', async () => {
    const res = await request(app).get('/api/weather/search?q=L');
    expect(res.status).toBe(400);
  });

  it('GET /api/weather/search - returns 400 when query missing', async () => {
    const res = await request(app).get('/api/weather/search');
    expect(res.status).toBe(400);
  });
});

describe('Cache Endpoints', () => {
  it('GET /api/weather/cache/stats - returns cache stats', async () => {
    weatherService.getCacheStats.mockReturnValue(mockCacheStats);
    const res = await request(app).get('/api/weather/cache/stats');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.cache).toBeDefined();
  });

  it('DELETE /api/weather/cache - clears cache', async () => {
    weatherService.clearCache.mockReturnValue(undefined);
    const res = await request(app).delete('/api/weather/cache');
    expect(res.status).toBe(200);
    expect(res.body.message).toContain('cleared');
  });
});

describe('Error Handling', () => {
  it('GET /nonexistent - returns 404 with JSON', async () => {
    const res = await request(app).get('/nonexistent-route');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Route not found');
  });
});
