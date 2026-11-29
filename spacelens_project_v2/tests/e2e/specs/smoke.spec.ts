import { test, expect } from '@playwright/test';

test.describe('SpaceLens Staging Environment: E2E Smoke & Routing Check', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('TC01: Verify web application loads successfully and displays branding', async ({ page }) => {
    await expect(page).toHaveTitle(/SpaceLens/i);
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('aside')).toBeVisible();
  });

  test('TC02: Verify SpaceLens-Demo URL routing across all 11 screens', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Nhịp vận hành hôm nay.' })).toBeVisible();

    await page.click('[data-tab="cameras"]');
    await expect(page).toHaveURL(/\/cameras$/);
    await expect(page.getByRole('heading', { name: 'Camera & thiết bị' })).toBeVisible();

    await page.click('[data-tab="zones"]');
    await expect(page).toHaveURL(/\/zones/);
    await expect(page.getByRole('heading', { name: 'Thiết lập vùng quan sát' })).toBeVisible();

    await page.click('[data-tab="heatmap"]');
    await expect(page).toHaveURL(/\/heatmap$/);
    await expect(page.getByRole('heading', { name: 'Bản đồ mật độ' })).toBeVisible();

    await page.click('[data-tab="journey"]');
    await expect(page).toHaveURL(/\/journey$/);
    await expect(page.getByRole('heading', { name: 'Hành trình trong không gian' })).toBeVisible();

    await page.click('[data-tab="dwell"]');
    await expect(page).toHaveURL(/\/dwell$/);
    await expect(page.getByRole('heading', { name: 'Thời gian lưu lại' })).toBeVisible();

    await page.click('[data-tab="reports"]');
    await expect(page).toHaveURL(/\/reports$/);
    await expect(page.getByRole('heading', { name: 'Báo cáo vận hành' })).toBeVisible();

    await page.click('[data-tab="members"]');
    await expect(page).toHaveURL(/\/members$/);
    await expect(page.getByRole('heading', { name: 'Hội viên' })).toBeVisible();

    await page.click('[data-tab="users"]');
    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole('heading', { name: 'Tài khoản & phân quyền' })).toBeVisible();

    await page.click('[data-tab="logs"]');
    await expect(page).toHaveURL(/\/logs$/);
    await expect(page.getByRole('heading', { name: 'Nhật ký kết nối' })).toBeVisible();

    await page.click('[data-tab="settings"]');
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { name: 'Cài đặt không gian' })).toBeVisible();
  });

  test('TC03: Verify page reload preserves URL, Browser Back/Forward works, and 404 renders fallback', async ({ page }) => {
    await page.click('[data-tab="cameras"]');
    await expect(page).toHaveURL(/\/cameras$/);

    await page.reload();
    await expect(page).toHaveURL(/\/cameras$/);
    await expect(page.getByRole('heading', { name: 'Camera & thiết bị' })).toBeVisible();

    await page.click('[data-tab="settings"]');
    await expect(page).toHaveURL(/\/settings$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/cameras$/);

    await page.goForward();
    await expect(page).toHaveURL(/\/settings$/);

    await page.goto('/duong-dan-khong-ton-tai');
    await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
  });

  test('TC04: Verify Camera Management Studio search & filter interaction', async ({ page }) => {
    await page.click('[data-tab="cameras"]');

    const searchInput = page.locator('input[aria-label="Tìm camera"]');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('CAM-01');
    await expect(searchInput).toHaveValue('CAM-01');
  });
});
