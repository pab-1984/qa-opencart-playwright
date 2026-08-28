import { Page, Locator } from '@playwright/test';

export class HomePage {
  readonly page: Page;
  readonly searchInput: Locator;
  readonly searchButton: Locator;
  readonly cartSummary: Locator;

  constructor(page: Page) {
    this.page = page;
    this.searchInput = page.locator('#search input[name="search"]');
    this.searchButton = page.locator('#search button');
    this.cartSummary = page.locator('#cart > button.dropdown-toggle');
  }

  async goto() {
    await this.page.goto('/');
  }

  async searchProduct(term: string) {
    await this.searchInput.fill(term);
    await this.searchButton.click();
  }
}
