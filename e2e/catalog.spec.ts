import { expect, test } from '@playwright/test';

test.describe('Каталог площадок', () => {
  test('поиск, фильтр по виду спорта и сброс фильтров', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.venue-card').first()).toBeVisible();

    const searchInput = page.getByPlaceholder('Например, «Теннис» или «Спортивная»');
    const searchResponse = page.waitForResponse(
      (response) => response.url().includes('/api/venues') && response.url().includes('search=') && response.ok()
    );
    await searchInput.fill('корт');
    await searchResponse;

    await expect(page.locator('.venue-card')).toHaveCount(1);
    await expect(page.locator('.venue-card')).toContainText('Теннисный корт');
    await expect(page.locator('.section-heading__hint')).toContainText('Найдено площадок: 1');

    const typeSelect = page.locator('.filters-card select').first();
    const filterResponse = page.waitForResponse(
      (response) => response.url().includes('/api/venues') && response.url().includes('type=FOOTBALL') && response.ok()
    );
    await typeSelect.selectOption({ label: 'Футбол' });
    await filterResponse;

    await expect(page.locator('.empty-state')).toContainText('Ничего не найдено');

    const resetResponse = page.waitForResponse(
      (response) => response.url().includes('/api/venues') && !response.url().includes('search=') && response.ok()
    );
    await page.locator('.empty-state').getByRole('button', { name: 'Сбросить фильтры' }).click();
    await resetResponse;

    await expect(searchInput).toHaveValue('');
    await expect(typeSelect).toHaveValue('');
    await expect(page.locator('.venue-card').first()).toBeVisible();
    expect(await page.locator('.venue-card').count()).toBeGreaterThanOrEqual(5);
  });

  test('сортировка по цене меняет порядок площадок', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.venue-card').first()).toBeVisible();

    const sortSelect = page.locator('.filters-card select').last();
    const response = page.waitForResponse(
      (response) => response.url().includes('/api/venues') && response.url().includes('sort=price_asc') && response.ok()
    );
    await sortSelect.selectOption({ label: 'Сначала дешевле' });
    await response;

    const prices = await page.locator('.venue-card__price').allInnerTexts();
    const numeric = prices.map((text) => Number(text.replace(/[^\d.,]/g, '').replace(',', '.')));
    expect(numeric.length).toBeGreaterThanOrEqual(2);
    const sorted = [...numeric].sort((a, b) => a - b);
    expect(numeric).toEqual(sorted);
  });

  test('переход на страницу площадки показывает расписание и даты', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.venue-card').first()).toBeVisible();

    await page.locator('.venue-card__title-row a').first().click();
    await expect(page).toHaveURL(/\/venues\/[0-9a-f-]+$/);
    await expect(page.locator('.venue-hero__info h1')).toBeVisible();
    await expect(page.locator('.breadcrumbs')).toContainText('Площадки');
    await expect(page.locator('.date-chip')).toHaveCount(14);
    await expect(page.locator('.slot-card').first()).toBeVisible();

    await page.locator('.breadcrumbs').getByRole('link', { name: 'Площадки' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.venue-card').first()).toBeVisible();
  });
});
