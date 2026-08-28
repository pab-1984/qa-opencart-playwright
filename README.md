# QA OpenCart · Playwright

Suite de automatización de casos de prueba con [Playwright](https://playwright.dev) sobre el sitio de entrenamiento [opencart.abstracta.us](https://opencart.abstracta.us), armada para el curso de Testing Automation de UTU.

Cubre tres flujos:

- **Búsqueda de productos** — resultados existentes y búsqueda sin resultados.
- **Agregar productos al carrito** — desde la ficha de producto y desde el buscador.
- **Validación de stock** — qué pasa cuando un producto figura "Out Of Stock", y qué pasa cuando se pide más cantidad de la disponible.

## Requisitos

- [Node.js](https://nodejs.org) 18 o superior
- npm (viene con Node)

## Instalación

```bash
git clone https://github.com/<tu-usuario>/qa-opencart-playwright.git
cd qa-opencart-playwright
npm install
npx playwright install chromium
```

El segundo comando descarga el navegador que usan los tests (no se sube al repo).

> Si en Windows `npx playwright ...` no hace nada (la terminal vuelve al prompt sin correr nada y sin error), usá `node node_modules/@playwright/test/cli.js ...` en su lugar. Los scripts de `npm` de este proyecto ya están armados así — ver la sección [Bug real #2](docs/bitacora-de-cero-a-verde.md#bug-real-2-la-terminal-que-no-respondía) de la bitácora.

## Cómo correr los tests

| Comando | Qué hace |
|---|---|
| `npm test` | Corre toda la suite en modo headless (como en CI) |
| `npm run test:headed` | Corre todo con el navegador visible, un test a la vez |
| `npm run test:ui` | Abre el [UI Mode](https://playwright.dev/docs/test-ui-mode) de Playwright: elegir tests, pausar, ver el DOM paso a paso |
| `npm run report` | Abre el reporte HTML de la última corrida (con video/trace si algo falló) |

## Estructura del proyecto

```
pages/    Page Objects: encapsulan selectores y acciones de cada pantalla
tests/    Specs de Playwright, uno por escenario
docs/     Material del curso (ver abajo)
playwright.config.ts
```

## Material del curso

- [**Bitácora: De cero a verde**](docs/bitacora-de-cero-a-verde.md) — cómo se armó esta suite paso a paso, incluyendo los dos bugs reales que aparecieron y cómo se resolvieron.
- [**Clase teórica: Selectores**](docs/clase-selectores.md) — qué es un selector, jerarquía de locators en Playwright, selectores frágiles vs. robustos, strict mode.
- [**Clase teórica: Page Object Model**](docs/clase-page-object-model.md) — el patrón POM, anatomía de una Page Object, errores comunes.
