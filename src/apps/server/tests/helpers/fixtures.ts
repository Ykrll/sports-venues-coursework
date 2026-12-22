import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app';
import { cacheDeleteByPrefix } from '../../src/lib/cache';
import { prisma } from '../../src/lib/prisma';

export const TEST_PASSWORD = 'password123';

let appInstance: Express | null = null;

export function getApp(): Express {
  if (!appInstance) {
    appInstance = createApp();
  }
  return appInstance;
}

export interface TestUsers {
  admin: { id: string; email: string; token: string };
  user: { id: string; email: string; token: string };
  user2: { id: string; email: string; token: string };
}

export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "reviews", "bookings", "subscriptions", "slots", "venues", "users" RESTART IDENTITY CASCADE'
  );
  await cacheDeleteByPrefix('');
}

export async function createTestUsers(): Promise<TestUsers> {
  const app = getApp();
  const hash = await bcrypt.hash(TEST_PASSWORD, 4);

  const [admin, user, user2] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'admin@test.local',
        password: hash,
        name: 'Администратор',
        role: 'ADMIN',
      },
    }),
    prisma.user.create({
      data: {
        email: 'user@test.local',
        password: hash,
        name: 'Пользователь',
        role: 'USER',
      },
    }),
    prisma.user.create({
      data: {
        email: 'user2@test.local',
        password: hash,
        name: 'Второй игрок',
        role: 'USER',
      },
    }),
  ]);

  async function login(email: string) {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email, password: TEST_PASSWORD });
    if (response.status !== 200) {
      throw new Error(`Не удалось войти под ${email}: ${response.status}`);
    }
    return response.body.data.token as string;
  }

  return {
    admin: { id: admin.id, email: admin.email, token: await login(admin.email) },
    user: { id: user.id, email: user.email, token: await login(user.email) },
    user2: { id: user2.id, email: user2.email, token: await login(user2.email) },
  };
}

export async function setupFixtures(): Promise<TestUsers> {
  await resetDatabase();
  return createTestUsers();
}

export function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export function futureDate(daysAhead: number, hour = 10): Date {
  const now = new Date();
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysAhead, hour, 0, 0, 0);
  return new Date(base);
}

export function dateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function createVenue(overrides: Record<string, unknown> = {}) {
  return prisma.venue.create({
    data: {
      name: 'Тестовая площадка',
      type: 'FOOTBALL',
      address: 'г. Минск, ул. Тестовая, 1',
      description: 'Описание тестовой площадки',
      pricePerHour: 40,
      amenities: ['Душ', 'Раздевалка'],
      ...overrides,
    },
  });
}

export async function createSlot(
  venueId: string,
  start: Date,
  durationHours = 1,
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED' = 'AVAILABLE'
) {
  return prisma.slot.create({
    data: {
      venueId,
      startTime: start,
      endTime: new Date(start.getTime() + durationHours * 60 * 60 * 1000),
      status,
    },
  });
}
