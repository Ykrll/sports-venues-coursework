import { expect, test } from '@playwright/test';
import { openFirstVenue, registerNewUser, selectDayWithSlots } from './helpers';

test.describe('Абонементы', () => {
  test('оформление месячного и годового абонемента со скидкой на бронирование', async ({ page }) => {
    await registerNewUser(page, 'Клиент Абонемента');

    await page.getByRole('link', { name: 'Абонементы', exact: true }).click();
    await expect(page).toHaveURL(/\/subscriptions$/);
    await expect(page.getByRole('heading', { name: 'Абонементы', exact: true })).toBeVisible();

    const activeCard = page.locator('.active-subscription-card');
    await expect(activeCard).toContainText('Абонемент не оформлен');

    const monthlyPlan = page.locator('.plan-card', { hasText: 'Месячный абонемент' });
    const yearlyPlan = page.locator('.plan-card', { hasText: 'Годовой абонемент' });

    await monthlyPlan.getByRole('button', { name: 'Оформить абонемент' }).click();
    const payModal = page.locator('.modal');
    await expect(payModal.getByRole('heading', { name: 'Оплата абонемента' })).toBeVisible();
    await expect(payModal).toContainText('29 BYN');
    await payModal.getByRole('button', { name: /^Оплатить/ }).click();
    await expect(page.locator('.alert--success')).toContainText('Скидка 10 %');
    await expect(activeCard).toContainText('Месячный · скидка 10 %');
    await expect(monthlyPlan.getByRole('button', { name: 'Активен' })).toBeDisabled();

    const history = page.locator('.subscriptions-history');
    await expect(history.locator('tbody tr')).toHaveCount(1);
    await expect(history.locator('tbody tr').first()).toContainText('Месячный');
    await expect(history.locator('tbody tr').first()).toContainText('Активен');

    await yearlyPlan.getByRole('button', { name: 'Переоформить' }).click();
    await expect(payModal.getByRole('heading', { name: 'Оплата абонемента' })).toBeVisible();
    await expect(payModal).toContainText('199 BYN');
    await payModal.getByRole('button', { name: /^Оплатить/ }).click();
    await expect(page.locator('.alert--success')).toContainText('Скидка 20 %');
    await expect(activeCard).toContainText('Годовой · скидка 20 %');
    await expect(yearlyPlan.getByRole('button', { name: 'Активен' })).toBeDisabled();

    await expect(history.locator('tbody tr')).toHaveCount(2);
    const yearlyRow = history.locator('tbody tr', { hasText: 'Годовой' });
    const monthlyRow = history.locator('tbody tr', { hasText: 'Месячный' });
    await expect(yearlyRow).toContainText('Активен');
    await expect(monthlyRow).toContainText('Неактивен');

    await page.getByRole('link', { name: 'Площадки', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await openFirstVenue(page);
    await selectDayWithSlots(page, 2);

    await page.locator('.slot-card--available').first().click();
    const modal = page.locator('.modal');
    await expect(modal.getByRole('heading', { name: 'Подтверждение бронирования' })).toBeVisible();
    await expect(modal).toContainText('Скидка по абонементу: −20 %');
    await expect(modal).toContainText('Итого:');
    await modal.getByRole('button', { name: 'Отмена', exact: true }).click();
    await expect(modal).toHaveCount(0);
  });
});
