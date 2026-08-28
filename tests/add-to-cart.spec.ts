import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { SearchResultsPage } from '../pages/SearchResultsPage';
import { ProductPage } from '../pages/ProductPage';
import { CartPage } from '../pages/CartPage';

const IPHONE_PRODUCT_ID = 40;

test.describe('Agregar productos al carrito', () => {
  test('agregar un producto desde su ficha actualiza el resumen del carrito', async ({ page }) => {
    const home = new HomePage(page);
    const product = new ProductPage(page);
    const cart = new CartPage(page);

    await product.goto(IPHONE_PRODUCT_ID);
    await product.addToCart();

    await expect(product.successAlert).toContainText('iPhone');
    await expect(home.cartSummary).toContainText('1 item(s)');

    await cart.goto();
    await expect(cart.rowByProduct('iPhone')).toBeVisible();
  });

  test('agregar un producto desde el buscador y verlo reflejado en el carrito', async ({ page }) => {
    const home = new HomePage(page);
    const results = new SearchResultsPage(page);
    const product = new ProductPage(page);
    const cart = new CartPage(page);

    await home.goto();
    await home.searchProduct('MacBook Air');
    await results.openProduct('MacBook Air');
    await product.addToCart();

    await cart.goto();
    const row = cart.rowByProduct('MacBook Air');
    await expect(row).toBeVisible();
    await expect(row).toContainText('$');
  });
});
