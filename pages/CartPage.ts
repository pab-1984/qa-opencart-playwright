import { Page, Locator } from '@playwright/test';

export class CartPage {
  readonly page: Page;
  readonly rows: Locator;
  readonly stockWarning: Locator;

  constructor(page: Page) {
    this.page = page;
    this.rows = page.locator('table.table-bordered tbody tr');
    this.stockWarning = page.locator('.alert-danger');
  }

  async goto() {
    await this.page.goto('/index.php?route=checkout/cart');
  }

  rowByProduct(name: string): Locator {
    return this.rows.filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  // OpenCart marca con "***" el nombre del producto en el carrito cuando la
  // cantidad pedida supera el stock real disponible (aunque la ficha diga "In Stock").
  async isProductFlaggedOutOfStock(name: string): Promise<boolean> {
    const text = await this.rowByProduct(name).locator('td').nth(1).textContent();
    return (text ?? '').includes('***');
  }

  async removeProduct(name: string) {
    await this.rowByProduct(name).locator('button.btn-danger').click();
  }
}
