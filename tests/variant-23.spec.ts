import { test, expect, type Page } from '@playwright/test';

const studentName = process.env.STUDENT_NAME;
const studentGroup = process.env.STUDENT_GROUP;
const promoCode = 'STUDENT10';

test.beforeEach(async ({ request }) => {
  expect(studentName, 'задайте STUDENT_NAME перед запуском тестов').toBeTruthy();
  expect(studentGroup, 'задайте STUDENT_GROUP перед запуском тестов').toBeTruthy();

  const loginResponse = await request.post('/api/v1/auth/login', {
    data: { username: studentName, group: studentGroup },
  });
  expect(loginResponse.status()).toBe(200);
  const { access_token: accessToken } = await loginResponse.json() as { access_token: string };

  const resetResponse = await request.post('/api/v1/workspace/reset', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { confirm: true },
  });
  expect(resetResponse.status()).toBe(204);
});

async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('ФИО').fill(studentName!);
  await page.getByLabel('Группа').fill(studentGroup!);
  await page.getByRole('button', { name: /войти/i }).click();
  await expect(page.getByText(studentName!, { exact: true })).toBeVisible();
  await expect(page.getByText(studentGroup!, { exact: true })).toBeVisible();
}

async function prepareDiscountedCart(page: Page) {
  await login(page);
  await page.getByRole('link', { name: 'Корзина' }).click();

  // Сбросьте сохранённое состояние своего пространства перед проверкой.
  const removeButtons = page.getByRole('button', { name: /^Удалить:/ });
  while (await removeButtons.count()) {
    await removeButtons.first().click();
  }
  const removePromo = page.getByRole('button', { name: 'Удалить промокод' });
  if (await removePromo.count()) {
    await removePromo.click();
  }

  await page.getByRole('link', { name: /каталог/i }).click();
  const search = page.getByRole('textbox', { name: /поиск/i });
  await search.fill('Термокружка');
  await page.getByRole('button', { name: 'В корзину: Термокружка' }).click();

  await search.fill('Кабель');
  await page.getByRole('button', { name: 'В корзину: Кабель' }).click();
  await page.getByRole('link', { name: 'Корзина' }).click();

  const cableQuantity = page.getByRole('spinbutton', { name: 'Количество: Кабель' });
  await cableQuantity.fill('2');
  await page.getByRole('button', { name: 'Обновить' }).last().click();

  const promo = page.getByRole('textbox', { name: 'Промокод' });
  await promo.fill(promoCode);
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(promo).toHaveValue(promoCode);
  await expect(page.getByRole('button', { name: 'Удалить промокод' })).toBeVisible();
}

async function orderIds(page: Page, expectedCount?: number): Promise<string[]> {
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Мои заказы' })).toBeVisible();
  const orderCards = page.locator('main a').filter({ hasText: 'ЗАКАЗ' });
  if (expectedCount === undefined) {
    await page.waitForLoadState('networkidle');
  } else {
    await expect(orderCards).toHaveCount(expectedCount);
  }
  const hrefs = await orderCards.evaluateAll((anchors) =>
    anchors.map((anchor) => (anchor as HTMLAnchorElement).href),
  );
  return [...new Set(hrefs
    .map((href) => new URL(href).pathname.replace(/\/+$/, ''))
    .filter((pathname) => /^\/orders\/[^/]+$/.test(pathname)))];
}

async function failWithBlankAddress(page: Page) {
  await page.getByRole('textbox', { name: 'Адрес доставки' }).fill('');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('textbox', { name: 'Адрес доставки' })).toBeVisible();
}

test('T01: вход по ФИО и группе, затем выход', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByLabel('ФИО')).toBeVisible();
  await expect(page.getByLabel('Группа')).toBeVisible();
});

test('T02: поиск термокружки и восстановление полного каталога', async ({ page }) => {
  await login(page);
  const search = page.getByRole('textbox', { name: /поиск/i });

  const initialProducts = page.locator('article');
  await expect(initialProducts.first()).toBeVisible();
  const initialCount = await initialProducts.count();
  expect(initialCount).toBeGreaterThan(0);

  await search.fill('круж');
  await search.press('Enter');
  await expect(page.getByText(/термокруж/i)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Учебная ошибка' })).toBeVisible();
  await expect(initialProducts).toHaveCount(1);

  await search.clear();
  await search.press('Enter');
  await expect(search).toHaveValue('');
  await expect(initialProducts).toHaveCount(initialCount);
});

test('T03: термокружка и два кабеля с промокодом сохраняются после перезагрузки', async ({ page }) => {
  await prepareDiscountedCart(page);
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Термокружка' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Кабель' })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Количество: Кабель' })).toHaveValue('2');
  await expect(page.getByRole('button', { name: 'Удалить промокод' })).toBeVisible();
  await expect(page.getByText(promoCode, { exact: true })).toBeVisible();
});

test('T04: отказ с адресом из пробелов сохраняет корзину и скидку', async ({ page }) => {
  await prepareDiscountedCart(page);
  await page.getByRole('textbox', { name: 'Имя получателя' }).fill(studentName!);
  await page.getByRole('textbox', { name: 'Адрес доставки' }).fill('   ');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();

  await expect(page.getByRole('textbox', { name: 'Адрес доставки' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Термокружка' })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Количество: Кабель' })).toHaveValue('2');
  await expect(page.getByRole('textbox', { name: 'Промокод' })).toHaveValue(promoCode);
});

test('T05: пустой адрес отклоняется, исправленный адрес позволяет оформить заказ', async ({ page }) => {
  await prepareDiscountedCart(page);
  const before = await orderIds(page);
  await page.getByRole('link', { name: 'Корзина' }).click();
  await failWithBlankAddress(page);
  await expect(page.getByRole('heading', { name: 'Термокружка' })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Количество: Кабель' })).toHaveValue('2');

  await page.getByRole('textbox', { name: 'Имя получателя' }).fill(studentName!);
  await page.getByRole('textbox', { name: 'Адрес доставки' }).fill('Москва, улица Тестовая, дом 1, квартира 1');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();

  await expect(page.getByText('Заказ оформлен. Спасибо за покупку!')).toBeVisible();
  const after = await orderIds(page);
  const newOrderHref = after.find((href) => !before.includes(href));
  expect(newOrderHref).toBeTruthy();
  await page.goto(new URL(newOrderHref!, 'https://testing.mtuci.tech').toString());
  await expect(page.getByText('Москва, улица Тестовая, дом 1, квартира 1')).toBeVisible();
});

test('T06: неудачная попытка не создаёт заказ, после исправления адреса создан ровно один', async ({ page }) => {
  await prepareDiscountedCart(page);
  const before = await orderIds(page);

  await page.getByRole('link', { name: 'Корзина' }).click();
  await failWithBlankAddress(page);
  const afterRejectedAttempt = await orderIds(page);
  expect(afterRejectedAttempt.sort()).toEqual(before.sort());

  await page.getByRole('link', { name: 'Корзина' }).click();
  await page.getByRole('textbox', { name: 'Имя получателя' }).fill(studentName!);
  await page.getByRole('textbox', { name: 'Адрес доставки' }).fill('Москва, улица Тестовая, дом 1, квартира 1');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();

  await expect(page.getByText('Заказ оформлен. Спасибо за покупку!')).toBeVisible();
  const afterSuccess = await orderIds(page, before.length + 1);
  expect(afterSuccess).toHaveLength(before.length + 1);
  const newOrderHref = afterSuccess.find((href) => !before.includes(href));
  expect(newOrderHref).toBeTruthy();

  await page.goto(new URL(newOrderHref!, 'https://testing.mtuci.tech').toString());
  await expect(page.getByText('Термокружка', { exact: true })).toBeVisible();
  await expect(page.getByText('Кабель', { exact: true })).toBeVisible();
  await expect(page.getByText('2 шт. × 400,00 ₽', { exact: true })).toBeVisible();
  await expect(page.getByText('Москва, улица Тестовая, дом 1, квартира 1')).toBeVisible();
  await expect(page.getByText('2 370,00 ₽', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Выйти' }).click();
  await login(page);
  await page.goto(new URL(newOrderHref!, 'https://testing.mtuci.tech').toString());
  await expect(page.getByText('Термокружка', { exact: true })).toBeVisible();
  await expect(page.getByText('Кабель', { exact: true })).toBeVisible();
  await expect(page.getByText('2 шт. × 400,00 ₽', { exact: true })).toBeVisible();
  await expect(page.getByText('Москва, улица Тестовая, дом 1, квартира 1')).toBeVisible();
  await expect(page.getByText('2 370,00 ₽', { exact: true })).toBeVisible();
});
