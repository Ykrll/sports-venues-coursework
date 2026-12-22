import { expect, test } from '@playwright/test';
import { loginAsDemo, openFirstVenue, selectDayWithSlots } from './helpers';

test.describe('Бронирование площадок', () => {
  test('полный цикл: создание брони, оплата и отмена с возвратом', async ({ page }) => {
    await loginAsDemo(page, 'user');
    await openFirstVenue(page);
    await selectDayWithSlots(page, 2);

    const notes = `E2E-бронирование-${Date.now()}`;
    const firstSlot = page.locator('.slot-card--available').first();
    const slotTime = (await firstSlot.locator('.slot-card__time').innerText()).trim();
    await firstSlot.click();

    const bookingModal = page.locator('.modal');
    await expect(bookingModal).toBeVisible();
    await expect(bookingModal.getByRole('heading', { name: 'Подтверждение бронирования' })).toBeVisible();
    await bookingModal.getByPlaceholder('Например, нужны ракетки или мяч').fill(notes);
    await bookingModal.getByRole('button', { name: 'Забронировать', exact: true }).click();

    await expect(bookingModal.getByRole('heading', { name: 'Бронирование создано' })).toBeVisible();
    await expect(bookingModal.locator('.alert--success')).toContainText('Слот забронирован');
    await bookingModal
      .locator('.modal__footer')
      .getByRole('button', { name: 'Закрыть', exact: true })
      .click();
    await expect(bookingModal).toHaveCount(0);

    await page.getByRole('link', { name: 'Мои брони' }).click();
    await expect(page).toHaveURL(/\/bookings$/);
    await expect(page.getByRole('heading', { name: 'Мои бронирования' })).toBeVisible();

    const card = page.locator('.booking-card', { hasText: notes });
    await expect(card).toBeVisible();
    await expect(card).toContainText(slotTime);
    await expect(card.locator('.badge--booking-pending')).toHaveText('Ожидает оплаты');
    await expect(card.locator('.badge--payment-pending')).toHaveText('Не оплачено');

    await card.getByRole('button', { name: /^Оплатить/ }).click();
    const payModal = page.locator('.modal');
    await expect(payModal.getByRole('heading', { name: 'Оплата бронирования' })).toBeVisible();
    await expect(payModal).toContainText('тестовый платёжный шлюз');
    await payModal.getByRole('button', { name: /^Оплатить/ }).click();

    await expect(page.locator('.alert--success')).toContainText('оплачено');
    await expect(card.locator('.badge--booking-confirmed')).toHaveText('Подтверждено');
    await expect(card.locator('.badge--payment-paid')).toHaveText('Оплачено');
    await expect(card.getByRole('button', { name: /^Оплатить/ })).toHaveCount(0);

    await card.getByRole('button', { name: 'Отменить', exact: true }).click();
    const cancelModal = page.locator('.modal');
    await expect(cancelModal.getByRole('heading', { name: 'Отмена бронирования' })).toBeVisible();
    await expect(cancelModal.locator('.alert--info')).toContainText('возврат 100 %');
    await cancelModal.getByPlaceholder('Например, изменились планы').fill('E2E отмена');
    await cancelModal.getByRole('button', { name: 'Подтвердить отмену' }).click();

    await expect(page.locator('.alert--success')).toContainText('отменено');
    await expect(card.locator('.badge--booking-cancelled')).toHaveText('Отменено');
    await expect(card.locator('.badge--payment-refunded')).toHaveText('Возврат оформлен');
    await expect(card).toContainText('Причина отмены: E2E отмена');
    await expect(card).toContainText('Возврат');
    await expect(card.getByRole('button', { name: 'Отменить', exact: true })).toHaveCount(0);
  });

  test('неавторизованный пользователь перенаправляется на вход при выборе слота', async ({ page }) => {
    await page.goto('/');
    await openFirstVenue(page);
    await selectDayWithSlots(page, 2);

    await page.locator('.slot-card--available').first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'С возвращением!' })).toBeVisible();
  });
});
