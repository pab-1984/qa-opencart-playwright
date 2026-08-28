# De cero a verde

Bitácora completa de cómo armamos, rompimos y arreglamos una suite de Playwright contra `opencart.abstracta.us` — desde instalar Node hasta ver los 6 tests en verde.

**Framework:** Playwright + TypeScript · **SUT:** opencart.abstracta.us · **Patrón:** Page Object Model · **Resultado final:** 6/6 tests pasando

## Índice

1. [Preparar el entorno](#1-preparar-el-entorno)
2. [Reconocer el sitio antes de tocar código](#2-reconocer-el-sitio-antes-de-tocar-código)
3. [Armar el Page Object Model](#3-armar-el-page-object-model)
4. [Los tres escenarios de prueba](#4-los-tres-escenarios-de-prueba)
5. [Bug real #1: el selector ambiguo](#5-bug-real-1-el-selector-ambiguo)
6. [Bug real #2: la terminal que no respondía](#6-bug-real-2-la-terminal-que-no-respondía)
7. [La corrida final, en limpio](#7-la-corrida-final-en-limpio)
8. [Para la próxima clase](#8-para-la-próxima-clase)

## 1. Preparar el entorno

Antes de que se cortara la luz la clase pasada, habíamos dejado el proyecto a mitad de camino: la carpeta creada, pero `pages/` y `tests/` vacías. Repasemos qué instalamos y en qué orden, porque esto es exactamente lo que van a repetir ustedes en sus máquinas.

### Requisito previo: Node.js

Playwright necesita Node.js instalado (usamos la v24). Con eso alcanza para tener `npm` y `npx` disponibles.

### Crear el proyecto

```bash
mkdir qa-opencart-playwright
cd qa-opencart-playwright
npm init -y
npm install -D @playwright/test @types/node typescript
npx playwright install chromium
```

Ese último comando descarga el navegador Chromium (y ffmpeg, para poder grabar video de los tests) en `%LOCALAPPDATA%\ms-playwright`. No es parte del proyecto: vive en tu máquina, no se sube al repo.

### La configuración base

Un solo archivo, `playwright.config.ts`, define todo lo compartido por los tests: la URL base del sitio y qué evidencia guardar cuando algo falla.

```ts
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: 'https://opencart.abstracta.us',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

> **Nota del docente:** ¿por qué `retain-on-failure` y no `on` a secas? Porque grabar todo, siempre, es carísimo en tiempo y disco. Solo necesitamos la prueba (screenshot, video, trace) cuando algo *sale mal* — que es exactamente cuando vamos a querer mirarla.

## 2. Reconocer el sitio antes de tocar código

Esta es la regla de oro de la clase de hoy: **nunca escriban un selector a ciegas**. Antes de escribir un solo test, navegué el sitio real con el navegador para anotar cómo está armado el HTML. Esto es lo que encontramos:

| Elemento | Selector real |
|---|---|
| Input de búsqueda (header) | `#search input[name="search"]` |
| Botón de búsqueda | `#search button` |
| Cantidad en la ficha de producto | `#input-quantity` |
| Botón "Add to Cart" | `#button-cart` |
| Mensaje de éxito | `.alert-success` |
| Tarjeta de producto (grilla) | `.product-layout` |
| Tabla del carrito | `table.table-bordered` |
| Aviso de stock insuficiente | `.alert-danger` |

Y ahí encontramos algo mucho más interesante que un selector: el comportamiento real de stock del sitio.

- El producto **MacBook** (id 43) figura permanentemente como `Availability: Out Of Stock` en su ficha.
- El **iPhone** (id 40) figura como `Availability: In Stock`... pero es un entorno de práctica compartido por todo el curso, así que el stock real en el carrito puede agotarse igual.
- Cuando eso pasa, OpenCart marca el producto con `***` en el carrito y muestra un banner: *"Products marked with \*\*\* are not available in the desired quantity or not in stock!"*

> **Nota del docente:** esto es oro para enseñar: el texto "In Stock" de la ficha es solo una etiqueta configurada por el vendedor, no una consulta en tiempo real al inventario. El carrito sí valida contra el stock de verdad. Como testers, tenemos que verificar el comportamiento real del sistema, no confiar en lo que dice la UI de entrada.

## 3. Armar el Page Object Model

Con los selectores confirmados, el siguiente paso es no repetirlos nunca en los tests. Cada pantalla del sitio se convierte en una clase: encapsula sus locators y sus acciones. Los tests van a leer casi como una descripción del caso de uso.

`pages/ProductPage.ts` — la ficha de producto:

```ts
export class ProductPage {
  readonly quantityInput: Locator;
  readonly addToCartButton: Locator;
  readonly successAlert: Locator;

  constructor(page: Page) {
    this.quantityInput = page.locator('#input-quantity');
    this.addToCartButton = page.locator('#button-cart');
    this.successAlert = page.locator('.alert-success');
  }

  async goto(productId: number) {
    await this.page.goto(`/index.php?route=product/product&product_id=${productId}`);
  }

  // El texto de disponibilidad no tiene selector propio en este theme,
  // así que se extrae por regex del texto completo del panel.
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

`pages/CartPage.ts` — el carrito:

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

  // OpenCart marca con "***" el nombre del producto en el carrito cuando la
  // cantidad pedida supera el stock real disponible.
  async isProductFlaggedOutOfStock(name: string): Promise<boolean> {
    const text = await this.rowByProduct(name).locator('td').nth(1).textContent();
    return (text ?? '').includes('***');
  }
}
```

> **Nota del docente:** fíjense en `getByRole('link', { name, exact: true })` dentro de `rowByProduct`. Si buscáramos por texto suelto, `"MacBook"` matchearía también `"MacBook Air"` y `"MacBook Pro"`. El `exact: true` es lo que evita ese falso positivo — y es exactamente el tipo de detalle que después nos iba a salvar (o complicar) en el bug de la próxima sección. Ver la [clase teórica de Page Object Model](clase-page-object-model.md) para el detalle completo del patrón.

## 4. Los tres escenarios de prueba

Con las cuatro Page Objects (`HomePage`, `SearchResultsPage`, `ProductPage`, `CartPage`) listas, escribimos tres archivos de test — uno por objetivo de la consigna.

**`tests/product-search.spec.ts`**
- Buscar "MacBook" devuelve resultados relacionados.
- Buscar algo inexistente devuelve cero resultados.

**`tests/add-to-cart.spec.ts`**
- Agregar un producto desde su ficha y verificar el mensaje de éxito + el resumen del carrito.
- Agregar un producto encontrado por búsqueda y verlo reflejado en el carrito.

**`tests/stock-validation.spec.ts`**
- El MacBook, marcado `Out Of Stock` en su ficha, aparece marcado con `***` en el carrito.
- Pedir **1000 unidades** de un producto "In Stock" (el iPhone) también dispara la advertencia — sin depender de saber cuánto stock real queda hoy.

> **Nota del docente:** ese truco de pedir una cantidad absurdamente alta es importante: como el entorno lo usan decenas de alumnos a la vez, el stock real cambia todo el tiempo. Un test que dependiera de "hoy quedan 12 unidades" sería frágil. Pedir 1000 garantiza superar el stock disponible *sea cual sea*.

## 5. Bug real #1: el selector ambiguo

Primera corrida completa. Cinco tests en verde, uno rojo:

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('#cart button')
Expected substring: "1 item(s)"
Error: strict mode violation: locator('#cart button') resolved to 2 elements:
    1) <button class="btn btn-inverse ... dropdown-toggle"> aka getByRole('button', { name: ' 1 item(s) - $' })
    2) <button title="Remove" class="btn btn-danger btn-xs"> aka getByTitle('Remove')
```

**¿Qué pasó?** El locator `#cart button` lo escribimos pensando solo en el botón que muestra "1 item(s) - $123.20". Pero apenas hay un producto en el carrito, OpenCart arma también un mini-carrito desplegable *dentro del mismo contenedor* `#cart`, con su propio botón "Remove" — oculto, pero presente en el DOM. Nuestro selector matcheaba los dos.

```diff
- this.cartSummary = page.locator('#cart button');
+ this.cartSummary = page.locator('#cart > button.dropdown-toggle');
```

Con `>` le pedimos el hijo *directo* de `#cart`, y con `.dropdown-toggle` apuntamos puntualmente al botón resumen. El botón "Remove" queda afuera porque está varios niveles más adentro.

> **Nota del docente:** este error no es un capricho de Playwright: es el **strict mode** haciendo su trabajo. Si un locator matchea más de un elemento y la acción no admite ambigüedad, el test falla en vez de "adivinar" cuál de los dos quisiste. Mejor un error claro en el momento que un test que aprieta el botón equivocado en silencio. Más sobre esto en la [clase teórica de selectores](clase-selectores.md).

## 6. Bug real #2: la terminal que no respondía

Con el test corregido, tocaba mostrar la suite corriendo con navegador visible (`--headed`) para que se vea en clase. Y acá apareció el segundo problema, más traicionero porque no tira ningún error:

```
$ npx playwright test --headed
(nada. la terminal vuelve al prompt casi al instante, sin correr un solo test)
```

Nada de output, código de salida 0, y ninguna ventana de Chromium abriéndose en ningún momento. Fuimos descartando causas en orden:

1. **¿Malentendido sobre qué navegador se abre?** Descartado: aunque Playwright abre *su propia* ventana (no la que ya tenías abierta), ni siquiera esa ventana nueva aparecía un instante.
2. **¿Los navegadores de Playwright están instalados?** Sí — `chromium` y `ffmpeg` estaban bajados y, corriendo Playwright de otra forma, los tests sí pasaban.
3. **¿Y si el problema es específicamente el comando `npx`?** Bingo. Probando `npx playwright --version` a secas — ni un test de por medio — tampoco devolvía nada. El wrapper `.cmd` que Windows usa para ejecutar `npx`/`playwright.cmd` se estaba comportando mal en ese entorno puntual.

**La salida:** saltear el wrapper y llamar directamente al script de Node que Playwright expone:

```diff
- npx playwright test --headed
+ node node_modules/@playwright/test/cli.js test --headed --workers=1
```

Y para no tener que acordarse de esa ruta larga, reescribimos los scripts del `package.json` para que llamen a Node directamente en vez de confiar en el binario `playwright` del PATH:

```json
"scripts": {
  "test":        "node node_modules/@playwright/test/cli.js test",
  "test:headed": "node node_modules/@playwright/test/cli.js test --headed --workers=1",
  "test:ui":     "node node_modules/@playwright/test/cli.js test --ui",
  "report":      "node node_modules/@playwright/test/cli.js show-report"
}
```

> **Nota del docente:** la lección de fondo acá no es sobre Playwright, es sobre **diagnosticar sin pánico**: cuando un comando "estándar" no hace nada y tampoco tira error, hay que aislar variables una por una (¿es el comando? ¿es la herramienta detrás? ¿es el entorno?) hasta encontrar la capa exacta que falla. Y conviene tener siempre un "plan B" de invocación — en este caso, saber que `node` llamado directo siempre es una alternativa confiable cuando el binario de conveniencia falla.

## 7. La corrida final, en limpio

Con los dos bugs resueltos, esto es lo que corre hoy sin sobresaltos:

```
$ npm run test:headed

Running 6 tests using 1 worker

ok 1 [chromium] › add-to-cart.spec.ts › agrega desde la ficha y actualiza el carrito (7.3s)
ok 2 [chromium] › add-to-cart.spec.ts › agrega desde el buscador y lo ve en el carrito (9.8s)
ok 3 [chromium] › product-search.spec.ts › producto existente muestra resultados (5.0s)
ok 4 [chromium] › product-search.spec.ts › producto inexistente no devuelve resultados (5.9s)
ok 5 [chromium] › stock-validation.spec.ts › "Out Of Stock" se refleja en el carrito (6.8s)
ok 6 [chromium] › stock-validation.spec.ts › cantidad excesiva dispara advertencia (6.1s)

6 passed (43.7s)
```

### Referencia rápida de comandos

| Comando | Para qué sirve |
|---|---|
| `npm test` | Corre toda la suite en modo headless (como en CI) |
| `npm run test:headed` | Corre todo con el navegador visible, un test a la vez |
| `npm run test:ui` | Abre el UI Mode: elegir tests, pausar, ver el DOM paso a paso |
| `npm run report` | Abre el reporte HTML de la última corrida (con video/trace si algo falló) |

## 8. Para la próxima clase

Lo que nos llevamos de hoy, en tres ideas:

- **Reconocé el sitio antes de escribir un selector.** Cinco minutos inspeccionando el DOM ahorran horas de tests frágiles.
- **El strict mode de Playwright es tu aliado.** Un error de "resolved to 2 elements" es información, no un obstáculo — les está mostrando una ambigüedad real que ustedes no habían visto.
- **Guardá siempre un plan B de ejecución.** Si el comando de conveniencia falla en silencio, saber invocar la herramienta "cruda" (Node directo, en este caso) es lo que te saca del apuro en el medio de una demo.

Como próximo desafío, les propongo extender la suite a un flujo de *checkout* completo, y convertir `stock-validation.spec.ts` en un test parametrizado que pruebe varios productos a la vez con `test.describe.parallel`. Lo vemos la clase que viene.

— Nos vemos en el próximo commit.
