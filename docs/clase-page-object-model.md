# Clase teórica: Page Object Model

> Material del curso de Testing Automation (UTU). Todos los ejemplos de esta clase son código real del proyecto `qa-opencart-playwright` — no hay ejemplos inventados.

## El problema que venimos a resolver

Imaginen que no existiera el patrón que vamos a ver hoy, y escribiéramos los tests de este proyecto "a mano", cada uno con sus propios selectores:

```ts
// tests/add-to-cart.spec.ts (sin Page Object Model)
test('agregar al carrito', async ({ page }) => {
  await page.goto('/index.php?route=product/product&product_id=40');
  await page.locator('#input-quantity').fill('1');
  await page.locator('#button-cart').click();
  await page.locator('.alert-success').waitFor({ state: 'visible' });
  // ...
});

test('validar stock', async ({ page }) => {
  await page.goto('/index.php?route=product/product&product_id=40');
  await page.locator('#input-quantity').fill('1000');   // repetido
  await page.locator('#button-cart').click();            // repetido
  await page.locator('.alert-success').waitFor({ state: 'visible' }); // repetido
  // ...
});
```

Dos tests, y ya tenemos el mismo selector de `#button-cart` copiado dos veces. Ahora multipliquen eso por 20 tests, 6 meses después, cuando OpenCart cambie ese botón de `id` a una clase. Van a tener que salir a buscar y reemplazar ese selector en 20 lugares distintos, con el riesgo de olvidarse alguno.

**Page Object Model (POM)** resuelve exactamente esto: cada pantalla (o componente) del sitio se representa como una clase. Esa clase es la *única* que conoce los selectores reales. Los tests le hablan a la clase, nunca al DOM directamente.

## Anatomía de una Page Object

Miremos `pages/ProductPage.ts` completo:

```ts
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
```

Tres partes, siempre:

1. **Constructor con locators `readonly`.** Se calculan una sola vez, cuando se crea el objeto, y quedan disponibles como propiedades. Cualquier test que necesite ese botón lo pide por su nombre (`product.addToCartButton`), nunca por su selector.
2. **Métodos de acción** (`goto`, `setQuantity`, `addToCart`). Encapsulan una interacción completa, a veces varios pasos (`addToCart` hace click *y* espera la confirmación). El test llama un método, no una secuencia de clicks sueltos.
3. **Métodos de consulta** (`getAvailabilityText`). Devuelven un dato — un string, un booleano, un número — para que el *test* decida qué hacer con ese dato.

## La regla de oro: los asserts viven en el test

Miren de nuevo `getAvailabilityText()`: devuelve un `string`, no compara nada. La comparación pasa en el test:

```ts
// tests/stock-validation.spec.ts
expect(await product.getAvailabilityText()).toBe('Out Of Stock');
```

La Page Object nunca dice "esto debería ser tal cosa". Solo sabe **cómo conseguir la información**. El test es el que sabe **qué se espera** de esa información. Esta separación es la que permite reusar la misma Page Object en tests que esperan cosas totalmente distintas del mismo dato — un test puede esperar `"In Stock"` y otro `"Out Of Stock"`, usando exactamente el mismo método.

> **La única excepción práctica** es una espera de sincronización, no un assert de negocio. En `addToCart()`, la línea `await this.successAlert.waitFor({ state: 'visible' })` no está verificando nada sobre el test — está esperando a que la aplicación termine su trabajo asíncrono antes de devolver el control. Es una espera, no una aseveración: no hace fallar el test con un mensaje de negocio, solo garantiza que el siguiente paso del test no arranque antes de tiempo.

## Cómo cambia la lectura de un test

Comparen el test real de este proyecto:

```ts
// tests/stock-validation.spec.ts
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
```

Se lee casi como el caso de prueba escrito en español: *ir al producto, verificar que dice out of stock, agregarlo, ir al carrito, verificar el aviso de stock, verificar que el producto está marcado.* Ningún `#selector-css` a la vista. Eso es exactamente el objetivo del patrón: **el test describe intención de negocio, la Page Object describe implementación técnica.**

## Encapsular colecciones: el caso de `CartPage`

No todas las Page Objects son "una pantalla completa". `CartPage` encapsula una tabla con filas repetidas, y expone un método que sabe encontrar *la fila de un producto puntual*:

```ts
export class CartPage {
  readonly rows: Locator;
  readonly stockWarning: Locator;

  constructor(page: Page) {
    this.rows = page.locator('table.table-bordered tbody tr');
    this.stockWarning = page.locator('.alert-danger');
  }

  rowByProduct(name: string): Locator {
    return this.rows.filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  async isProductFlaggedOutOfStock(name: string): Promise<boolean> {
    const text = await this.rowByProduct(name).locator('td').nth(1).textContent();
    return (text ?? '').includes('***');
  }
}
```

Ningún test necesita saber que las filas viven en un `<table class="table-bordered">`, ni que la marca de "sin stock" es literalmente el string `"***"` en la segunda columna. Esos son detalles de implementación de OpenCart — si mañana cambia el theme, se arregla en **un solo lugar**.

## Errores comunes con este patrón

- **Poner asserts dentro de la Page Object.** Si `ProductPage` empieza a tener `expect(...)` adentro, perdés la posibilidad de reusarla en tests que esperan resultados distintos. Guardá los `expect` para el archivo `.spec.ts`.
- **El "God Object": una sola clase para todo el sitio.** Si `HomePage` termina teniendo métodos para buscar, agregar al carrito y hacer checkout, dejó de representar una pantalla y se volvió un cajón de sastre. Una clase por pantalla (o por componente reusable, como un header o una tarjeta de producto).
- **Duplicar en vez de reusar.** Si dos Page Objects necesitan lo mismo (por ejemplo, leer el resumen del carrito desde el header), ese locator debería vivir en un solo lugar — en este proyecto, en `HomePage`, porque el header aparece en todas las pantallas.
- **Locators no reutilizables por estar mal tipados o privados.** Declarar los locators como propiedades públicas (`readonly`) es lo que permite que un test le pida un `expect` directo a `cart.stockWarning` sin que `CartPage` necesite un método a medida para cada verificación posible.

## Checklist antes de dar una Page Object por terminada

1. **¿Representa una sola pantalla o componente?** Si hace de todo, dividila.
2. **¿Tiene algún `expect` adentro?** Si sí, sacalo — que lo decida el test.
3. **¿Sus locators son `readonly` y públicos?** Así cualquier test puede usarlos directamente para sus propios asserts.
4. **¿Sus métodos de acción tienen nombres de negocio** (`addToCart`, `setQuantity`) **y no técnicos** (`clickButton3`, `fillInput2`)?

## Ejercicio para la clase

Usando el mismo patrón que `ProductPage` y `CartPage`, armen una `CheckoutPage` para el flujo de compra de OpenCart (`route=checkout/checkout`). Como mínimo necesita:

- Un locator para el método de envío y otro para el de pago.
- Un método `confirmOrder()` que encapsule el click final.
- Un método de consulta `getOrderTotal()` que devuelva el total mostrado, sin hacer ningún `expect` adentro.

Después, escriban un test en `tests/` que use `ProductPage`, `CartPage` y su nueva `CheckoutPage` juntas para completar una compra de punta a punta.

---

Clase anterior: [Selectores](clase-selectores.md) · Bitácora del proyecto: [De cero a verde](bitacora-de-cero-a-verde.md)
