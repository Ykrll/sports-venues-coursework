import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getApp } from '../helpers/fixtures';

const app = () => getApp();

describe('Служебные эндпоинты и наблюдаемость', () => {
  it('GET /health возвращает статус и uptime', async () => {
    const response = await request(app()).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok' });
    expect(response.body.timestamp).toEqual(expect.any(String));
    expect(response.body.uptimeSeconds).toEqual(expect.any(Number));
    expect(response.headers['x-request-id']).toEqual(expect.any(String));
  });

  it('GET /ready проверяет соединение с базой данных', async () => {
    const response = await request(app()).get('/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready', database: 'ok' });
  });

  it('GET /metrics отдаёт метрики Prometheus', async () => {
    await request(app()).get('/health');

    const response = await request(app()).get('/metrics');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('http_requests_total');
    expect(response.text).toContain('http_request_duration_seconds_bucket');
    expect(response.text).toContain('sports_venues_process_cpu_user_seconds_total');
    expect(response.text).toContain('cache_operations_total');
    expect(response.text).toContain('bookings_created_total');
    expect(response.text).toContain('ws_connections');
  });

  it('GET /openapi.json и /api-docs отдают документацию API', async () => {
    const spec = await request(app()).get('/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe('3.0.3');
    expect(spec.body.info.title).toContain('Играем');
    expect(spec.body.paths).toHaveProperty('/api/venues');
    expect(spec.body.paths).toHaveProperty('/api/bookings');
    expect(spec.body.paths).toHaveProperty('/api/subscriptions');
    expect(spec.body.paths).toHaveProperty('/api/reviews');

    const docs = await request(app()).get('/api-docs/');
    expect(docs.status).toBe(200);
    expect(docs.text).toContain('swagger');
  });

  it('GET / возвращает описание сервиса, а неизвестный маршрут — 404 в едином формате', async () => {
    const root = await request(app()).get('/');
    expect(root.status).toBe(200);
    expect(root.body).toMatchObject({
      name: 'Спортплощадки «Играем?» API',
      version: '1.0.0',
      docs: '/api-docs',
      openapi: '/openapi.json',
      health: '/health',
    });

    const missing = await request(app()).get('/api/unknown-route');
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND' },
    });
  });

  it('возвращает 400 INVALID_JSON при некорректном JSON в теле запроса', async () => {
    const response = await request(app())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken"');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_JSON' },
    });
  });
});
