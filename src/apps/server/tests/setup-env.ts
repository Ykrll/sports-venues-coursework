process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/sports_venues_test?schema=public';
process.env.JWT_SECRET = 'test-secret-for-automated-tests-only-0123456789';
process.env.JWT_EXPIRES_IN = '1h';
process.env.REDIS_URL = '';
process.env.LOG_LEVEL = 'silent';
process.env.CORS_ORIGIN = 'http://localhost:5173';
