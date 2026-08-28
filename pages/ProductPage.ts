import { Page, Locator } from '@playwright/test';

export class ProductPage {
  readonly page: Page;
  readonly quantityInput: Locator;
  readonly addToCartButton: Locator;
  readonly successAlert: Locator;

  constructor(page: Page) {
    this.page = page;
    this.quantityInput = page.locator('#input-quantity');
    this.addToCartButton = page.locator('#button-cart');
    this.successAlert = page.locator('.alert-success');
  }

  async goto(productId: number) {
    await this.page.goto(`/index.php?route=product/product&product_id=${productId}`);
  }

  // El texto de disponibilidad no tiene un selector propio en este theme,
  // así que se extrae por regex del texto completo del panel de producto.
  async getAvailabilityText(): Promise<string> {
    const content = await this.page.locator('#content').innerText();
    const match = content.match(/Availability:\s*([^\n]+)/);
    return match ? match[1].trim() : '';
  }

  async setQuantity(qty: number) {
    await this.quantityInput.fill(qty.toString());
  }

  async addToCart() {
    await this.addToCartButton.click();
    await this.successAlert.waitFor({ state: 'visible' });
  }
}
