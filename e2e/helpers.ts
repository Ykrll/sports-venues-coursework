import { expect, type Page } from '@playwright/test';

export const DEMO_PASSWORD = 'password123';

export async function loginAsDemo(page: Page, role: 'user' | 'admin' = 'user') {
  await page.goto('/login');
  await page
    .getByRole('button', { name: role === 'admin' ? 'Администратор' : 'Пользователь', exact: true })
    .click();
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(role === 'admin' ? /\/admin$/ : /\/$/);
  await expect(page.locator('.site-header')).toContainText(
    role === 'admin' ? 'Администратор' : 'Тестовый пользователь'
  );
}

export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 10_000)}@example.com`;
}

export async function registerNewUser(page: Page, name = 'E2E Игрок'): Promise<string> {
  const email = uniqueEmail();
  await page.goto('/register');
  await page.getByPlaceholder('Как к вам обращаться').fill(name);
  await page.getByPlaceholder('name@example.com').fill(email);
  await page.getByPlaceholder('Минимум 8 символов, буквы и цифры').fill('Password123');
  await page.getByPlaceholder('Ещё раз').fill('Password123');
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.site-header')).toContainText(name);
  return email;
}

export async function openFirstVenue(page: Page) {
  await expect(page.locator('.venue-card').first()).toBeVisible();
  await page.locator('.venue-card__title-row a').first().click();
  await expect(page).toHaveURL(/\/venues\/[0-9a-f-]+$/);
  await expect(page.locator('.venue-hero__info h1')).toBeVisible();
}

/**
 * Открывает на странице площадки будущий день с доступными слотами
 * и возвращает индекс выбранного дня в ленте дат.
 */
export async function selectDayWithSlots(page: Page, preferredIndex = 2): Promise<number> {
  const schedule = page.locator('.schedule-section');
  await expect(schedule.locator('.slots-grid, .empty-state').first()).toBeVisible();

  const chips = page.locator('.date-chip');
  const activeIndex = await chips.evaluateAll((elements) =>
    elements.findIndex((element) => element.classList.contains('date-chip--active'))
  );
  const targetIndex = preferredIndex === activeIndex ? (preferredIndex + 1) % 14 : preferredIndex;

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/slots') && response.url().includes('date=') && response.ok()
  );
  await chips.nth(targetIndex).click();
  await responsePromise;
  await expect(page.locator('.slot-card--available').first()).toBeVisible();
  return targetIndex;
}
