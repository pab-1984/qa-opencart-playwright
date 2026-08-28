import { test, expect } from '@playwright/test';
import { ProductPage } from '../pages/ProductPage';
import { CartPage } from '../pages/CartPage';

const OUT_OF_STOCK_PRODUCT_ID = 43; // MacBook: catalogado como "Out Of Stock"
const IN_STOCK_PRODUCT_ID = 40; // iPhone: la ficha dice "In Stock"

test.describe('Validación de stock al agregar al carrito', () => {
  test('un producto marcado "Out Of Stock" en la ficha se refleja como tal en el carrito', async ({ page }) => {
    const product = new ProductPage(page);
    const cart = new CartPage(page);

    await product.goto(OUT_OF_STOCK_PRODUCT_ID);
    expect(await product.getAvailabilityText()).toBe('Out Of Stock');

    await product.addToCart();

    await cart.goto();
    await expect(cart.stockWarning).toBeVisible();
    expect(await cart.isProductFlaggedOutOfStock('MacBook')).toBe(true);
  });

  // El stock real de este entorno de práctica es limitado y varía porque lo usan
  // muchos alumnos en simultáneo. Pedir una cantidad muy alta garantiza superar
  // el disponible sin depender del número exacto de unidades en inventario.
  test('pedir más cantidad de la disponible dispara la advertencia de stock insuficiente', async ({ page }) => {
    const product = new ProductPage(page);
    const cart = new CartPage(page);

    await product.goto(IN_STOCK_PRODUCT_ID);
    expect(await product.getAvailabilityText()).toBe('In Stock');

    await product.setQuantity(1000);
    await product.addToCart();

    await cart.goto();
    await expect(cart.stockWarning).toContainText('not available in the desired quantity');
    expect(await cart.isProductFlaggedOutOfStock('iPhone')).toBe(true);
  });
});
