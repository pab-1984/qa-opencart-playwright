import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { SearchResultsPage } from '../pages/SearchResultsPage';

test.describe('Búsqueda de productos', () => {
  test('buscar un producto existente muestra resultados relacionados', async ({ page }) => {
    const home = new HomePage(page);
    const results = new SearchResultsPage(page);

    await home.goto();
    await home.searchProduct('MacBook');

    await expect(page).toHaveURL(/route=product\/search/);
    expect(await results.getResultsCount()).toBeGreaterThan(0);
    await expect(results.productByName('MacBook')).toBeVisible();
  });

  test('buscar un producto inexistente no devuelve resultados', async ({ page }) => {
    const home = new HomePage(page);
    const results = new SearchResultsPage(page);

    await home.goto();
    await home.searchProduct('zzznoresult123');

    expect(await results.getResultsCount()).toBe(0);
  });
});
