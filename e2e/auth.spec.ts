import { expect, test } from '@playwright/test';
import { loginAsDemo, registerNewUser } from './helpers';

test.describe('Аутентификация и доступ', () => {
  test('главная страница открывается и показывает каталог площадок', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/Играем/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Найдите площадку');
    await expect(page.locator('.site-header')).toContainText('Играем?');

    const cards = page.locator('.venue-card');
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator('.section-heading__hint')).toContainText('Найдено площадок:');
  });

  test('неавторизованный пользователь перенаправляется на страницу входа', async ({ page }) => {
    await page.goto('/bookings');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'С возвращением!' })).toBeVisible();
  });

  test('вход с неверным паролем показывает сообщение об ошибке', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('name@example.com').fill('user@sports-venues.com');
    await page.getByPlaceholder('Минимум 8 символов').fill('wrong-password-1');
    await page.getByRole('button', { name: 'Войти', exact: true }).click();

    await expect(page.locator('.alert--error')).toContainText('Неверный email или пароль');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('демо-пользователь входит и выходит из аккаунта', async ({ page }) => {
    await loginAsDemo(page, 'user');

    await expect(page.getByRole('link', { name: 'Мои брони' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Абонементы', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Администрирование' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Выйти' }).click();
    await expect(page.locator('.site-header')).toContainText('Войти');
    await expect(page.locator('.site-header')).not.toContainText('Мои брони');
  });

  test('обычный пользователь не получает доступ к разделу администрирования', async ({ page }) => {
    await loginAsDemo(page, 'user');
    await page.goto('/admin');

    await expect(page.getByRole('heading', { name: 'Доступ запрещён' })).toBeVisible();
    await expect(page.locator('.tabs')).toHaveCount(0);
  });

  test('регистрация нового пользователя с валидацией формы', async ({ page }) => {
    await page.goto('/register');

    await page.getByPlaceholder('Как к вам обращаться').fill('А');
    await page.getByPlaceholder('name@example.com').fill('invalid-email');
    await page.getByPlaceholder('Минимум 8 символов, буквы и цифры').fill('short');
    await page.getByPlaceholder('Ещё раз').fill('other');
    await page.getByRole('button', { name: 'Зарегистрироваться' }).click();

    await expect(page.locator('.field__error', { hasText: 'Имя должно содержать минимум 2 символа' })).toBeVisible();
    await expect(page.locator('.field__error', { hasText: 'Некорректный email' })).toBeVisible();
    await expect(page.locator('.field__error', { hasText: 'Пароль должен содержать минимум 8 символов' })).toBeVisible();
    await expect(page.locator('.field__error', { hasText: 'Пароли не совпадают' })).toBeVisible();

    const email = await registerNewUser(page, 'Новый Игрок');
    expect(email).toContain('@example.com');
    await expect(page.getByRole('link', { name: 'Мои брони' })).toBeVisible();
  });
});
