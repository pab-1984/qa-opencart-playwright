import { Page, Locator } from '@playwright/test';

export class SearchResultsPage {
  readonly page: Page;
  readonly products: Locator;

  constructor(page: Page) {
    this.page = page;
    this.products = page.locator('.product-layout');
  }

  // Coincidencia exacta por el texto del link del producto: evita que "MacBook"
  // matchee también "MacBook Air" o "MacBook Pro".
  productByName(name: string): Locator {
    return this.products.filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  async getResultsCount(): Promise<number> {
    return this.products.count();
  }

  async openProduct(name: string) {
    await this.productByName(name).getByRole('link', { name, exact: true }).first().click();
  }
}
