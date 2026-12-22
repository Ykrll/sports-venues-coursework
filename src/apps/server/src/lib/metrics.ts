import client from 'prom-client';

export const metricsRegistry = new client.Registry();

client.collectDefaultMetrics({
  register: metricsRegistry,
  prefix: 'sports_venues_',
});

export const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Общее количество HTTP-запросов',
  labelNames: ['method', 'route', 'status'],
  registers: [metricsRegistry],
});

export const httpRequestDurationSeconds = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Длительность обработки HTTP-запросов в секундах',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});

export const cacheOperationsTotal = new client.Counter({
  name: 'cache_operations_total',
  help: 'Операции с кэшем',
  labelNames: ['result'],
  registers: [metricsRegistry],
});

export const bookingsCreatedTotal = new client.Counter({
  name: 'bookings_created_total',
  help: 'Количество созданных бронирований',
  registers: [metricsRegistry],
});

export const bookingsCancelledTotal = new client.Counter({
  name: 'bookings_cancelled_total',
  help: 'Количество отменённых бронирований',
  registers: [metricsRegistry],
});

export const wsConnectionsGauge = new client.Gauge({
  name: 'ws_connections',
  help: 'Количество активных WebSocket-соединений',
  registers: [metricsRegistry],
});
