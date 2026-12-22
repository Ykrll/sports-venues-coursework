import { expect, test } from '@playwright/test';
import { loginAsDemo } from './helpers';

test.describe('Панель администратора', () => {
  test('администратор входит в панель и видит все разделы', async ({ page }) => {
    await loginAsDemo(page, 'admin');

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: 'Администрирование' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Площадки' })).toHaveAttribute('aria-selected', 'true');

    await page.getByRole('tab', { name: 'Слоты' }).click();
    await expect(page.getByRole('heading', { name: /^Расписание/ })).toBeVisible();

    await page.getByRole('tab', { name: 'Бронирования' }).click();
    await expect(page.getByRole('heading', { name: 'Все бронирования' })).toBeVisible();

    await page.getByRole('tab', { name: 'Отзывы' }).click();
    await expect(page.getByRole('heading', { name: /^Отзывы/ })).toBeVisible();

    await page.getByRole('tab', { name: 'Абонементы' }).click();
    await expect(page.getByRole('heading', { name: 'Абонементы пользователей' })).toBeVisible();
  });

  test('CRUD площадки: создание, редактирование и удаление', async ({ page }) => {
    await loginAsDemo(page, 'admin');
    await expect(page.getByRole('heading', { name: /^Площадки \(/ })).toBeVisible();

    const venueName = `E2E-площадка-${Date.now()}`;
    await page.getByRole('button', { name: '+ Добавить площадку' }).click();

    const modal = page.locator('.modal');
    await expect(modal.getByRole('heading', { name: 'Новая площадка' })).toBeVisible();
    await modal.locator('label', { hasText: 'Название *' }).locator('input').fill(venueName);
    await modal.locator('label', { hasText: 'Вид спорта *' }).locator('select').selectOption('BADMINTON');
    await modal.locator('label', { hasText: 'Адрес *' }).locator('input').fill('г. Минск, ул. Тестовая, 1');
    await modal.locator('label', { hasText: 'Цена за час, BYN *' }).locator('input').fill('25');
    await modal.locator('label', { hasText: 'Удобства (через запятую)' }).locator('input').fill('Душ, Парковка');
    await modal.getByRole('button', { name: 'Сохранить' }).click();

    await expect(page.locator('.alert--success')).toContainText(`Площадка «${venueName}» создана`);
    const row = page.locator('table tbody tr', { hasText: venueName });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Бадминтон');
    await expect(row).toContainText('25 BYN');
    await expect(row).toContainText('Активна');

    await row.getByRole('button', { name: 'Изменить' }).click();
    await expect(modal.getByRole('heading', { name: 'Редактирование площадки' })).toBeVisible();
    await modal.locator('label', { hasText: 'Цена за час, BYN *' }).locator('input').fill('30');
    await modal.getByRole('checkbox').uncheck();
    await modal.getByRole('button', { name: 'Сохранить' }).click();

    await expect(page.locator('.alert--success')).toContainText(`Площадка «${venueName}» обновлена`);
    await expect(row).toContainText('30 BYN');
    await expect(row).toContainText('Скрыта');

    await row.getByRole('button', { name: 'Удалить' }).click();
    await expect(modal.getByRole('heading', { name: 'Удаление площадки' })).toBeVisible();
    await modal.getByRole('button', { name: 'Удалить', exact: true }).click();

    await expect(page.locator('.alert--success')).toContainText(`Площадка «${venueName}» удалена`);
    await expect(row).toHaveCount(0);
  });

  test('администратор завершает подтверждённую бронь', async ({ page, request }) => {
    const loginResponse = await request.post('/api/auth/login', {
      data: { email: 'user@sports-venues.com', password: 'password123' },
    });
    expect(loginResponse.ok()).toBeTruthy();
    const token = (await loginResponse.json()).data.token as string;
    const headers = { Authorization: `Bearer ${token}` };

    const venuesResponse = await request.get('/api/venues?limit=1');
    const venueId = (await venuesResponse.json()).data.items[0].id as string;
    const date = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const slotsResponse = await request.get(
      `/api/slots?venueId=${venueId}&date=${date}&status=AVAILABLE&limit=20`
    );
    const slot = (await slotsResponse.json()).data.items[0];
    expect(slot).toBeTruthy();

    const created = await request.post('/api/bookings', {
      headers,
      data: { slotId: slot.id, notes: `E2E-admin-${Date.now()}` },
    });
    expect(created.status()).toBe(201);
    const bookingId = (await created.json()).data.id as string;
    const paid = await request.post(`/api/bookings/${bookingId}/pay`, { headers, data: {} });
    expect(paid.status()).toBe(200);

    await loginAsDemo(page, 'admin');
    await page.getByRole('tab', { name: 'Бронирования' }).click();
    await expect(page.getByRole('heading', { name: 'Все бронирования' })).toBeVisible();

    const row = page.locator('table tbody tr', { hasText: 'user@sports-venues.com' }).first();
    await expect(row).toBeVisible();
    await expect(row.locator('.badge--booking-confirmed')).toHaveText('Подтверждено');
    await row.getByRole('button', { name: 'Завершить' }).click();

    await expect(page.locator('.alert--success')).toContainText('завершено');
    await expect(row.locator('.badge--booking-completed')).toHaveText('Завершено');
    await expect(row.getByRole('button', { name: 'Завершить' })).toHaveCount(0);
  });
});
