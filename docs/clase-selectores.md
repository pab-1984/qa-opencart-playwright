# Clase teórica: Selectores

> Material del curso de Testing Automation (UTU). Todos los ejemplos de esta clase son código real del proyecto `qa-opencart-playwright` — no hay ejemplos inventados.

## Por qué esto es lo primero que enseño

Un test de UI no es más que esto: **encontrar un elemento, y hacer algo con él (o leer algo de él)**. Todo lo demás — asserts, Page Objects, fixtures — se construye arriba de esa operación básica. Si la forma de encontrar el elemento es mala, todo lo que se construye arriba hereda esa fragilidad. Por eso arrancamos por acá y no por "cómo escribir un test".

## 1. Selector vs. Locator

Un **selector** es una cadena de texto que describe cómo ubicar un nodo del DOM: `#input-quantity`, `.product-layout`, `//div[@class="price"]`.

Un **locator** (el concepto de Playwright) es un objeto que *representa la intención* de encontrar ese elemento, y se re-evalúa cada vez que se usa. Esto es distinto de librerías más viejas donde `$(selector)` busca el elemento una sola vez, en el instante en que se llama.

```ts
// Esto NO busca nada todavía. Es una promesa de "cuando lo necesite, buscalo así".
const addToCartButton = page.locator('#button-cart');

// Acá sí se busca (y se espera hasta que esté listo para recibir el click).
await addToCartButton.click();
```

Esta diferencia es la base de por qué Playwright necesita muchas menos esperas explícitas (`sleep`, `wait`) que herramientas más viejas: como el locator se re-evalúa en el momento de la acción, y esa acción **espera automáticamente** a que el elemento exista, sea visible y sea interactuable, la sincronización viene incluida.

## 2. La jerarquía de locators (de mejor a peor)

Playwright recomienda un orden de preferencia. No es dogma: es una guía de qué tan bien un locator sobrevive a cambios que no afectan la funcionalidad del sitio (rediseños visuales, refactors de CSS).

### 2.1 Por rol de accesibilidad — el ideal

`getByRole` busca por lo que un lector de pantalla (o cualquier usuario) percibe: "esto es un botón llamado tal cosa", "esto es un link llamado tal otra". Es el más estable porque describe *qué es el elemento para el usuario*, no *cómo está implementado*.

```ts
// pages/SearchResultsPage.ts
return this.products.filter({ has: this.page.getByRole('link', { name, exact: true }) });
```

### 2.2 Por texto visible para la persona usuaria

`getByLabel`, `getByPlaceholder`, `getByText`, `getByAltText`, `getByTitle` — todos apuntan a algo que una persona ve en pantalla, no a la estructura interna del HTML.

```ts
// pages/HomePage.ts — el input de búsqueda del header
this.searchInput = page.locator('#search input[name="search"]');
// una alternativa "centrada en usuario" hubiera sido:
// page.getByPlaceholder('Search')
```

### 2.3 Por `data-testid`

Cuando el equipo de desarrollo agrega atributos pensados exclusivamente para testing (`data-testid="add-to-cart"`), es el locator más estable de todos ante rediseños — porque nadie los toca "sin querer" al cambiar un estilo. Requiere que el equipo de producto coopere agregándolos. El theme de OpenCart que usamos no tiene ninguno, así que en este proyecto no aparece — pero si ustedes trabajan en un producto propio, **es la primera herramienta que deberían pedirle a desarrollo.**

### 2.4 Selectores CSS

`page.locator('#id')`, `.clase`, `tag[atributo="valor"]`. Es el escalón donde vive la mayoría de nuestro proyecto, porque estamos probando un sitio de terceros: no elegimos su HTML, y este theme no siempre expone roles o textos únicos.

```ts
// pages/ProductPage.ts
this.quantityInput = page.locator('#input-quantity');
this.addToCartButton = page.locator('#button-cart');
this.successAlert = page.locator('.alert-success');
```

### 2.5 XPath — último recurso

Muy poderoso (puede navegar hacia arriba en el árbol, hacer lógica compleja), pero ilegible y el más frágil ante cambios de estructura. No aparece en este proyecto.

> **Regla práctica:** empezá siempre por el escalón más alto que el sitio te permita. Bajá un escalón solo cuando el anterior no te da un locator único o estable.

## 3. Qué hace que un selector sea frágil

- **Depender de la posición en el DOM:** `div:nth-child(3)` se rompe apenas alguien agrega o reordena un elemento hermano.
- **Depender de clases generadas por el framework:** clases tipo `css-1a2b3c` (comunes en apps con CSS-in-JS) cambian en cada build. Nunca son estables.
- **Depender de texto sin acotar:** buscar por `"MacBook"` sin más contexto, en una página que también tiene `"MacBook Air"` y `"MacBook Pro"`.
- **Selectores "de más":** copiar del inspector del navegador un selector con 5 clases encadenadas, cuando 1 atributo alcanza. Cuantas más condiciones tiene un selector, más superficie tiene para romperse.

## 4. El caso real: exacto vs. substring

Este es el ejemplo que más nos costó en el proyecto. Buscar `"MacBook"` en la grilla de resultados matchea tres productos: **MacBook**, **MacBook Air** y **MacBook Pro** — porque por defecto, matchear por texto en Playwright es un *substring match*, no una igualdad.

```ts
// pages/SearchResultsPage.ts
productByName(name: string): Locator {
  return this.products.filter({ has: this.page.getByRole('link', { name, exact: true }) });
}
```

`exact: true` le pide al locator la coincidencia *exacta* del nombre accesible del link, no una coincidencia parcial. Sin esa opción, `productByName('MacBook')` hubiera devuelto 3 elementos en vez de 1 — un desastre silencioso, porque el test podría seguir "funcionando" pero validando el producto equivocado.

Herramientas que usamos para acotar un locator a exactamente lo que queremos:

| Método | Para qué sirve |
|---|---|
| `.filter({ hasText })` | Quedarse con los elementos de una colección que contienen cierto texto |
| `.filter({ has: locator })` | Quedarse con los que contienen *otro locator* adentro (más preciso que texto suelto) |
| `.first()` / `.last()` / `.nth(i)` | Elegir una posición puntual dentro de varios matches, cuando sí es válido que haya más de uno |
| `{ exact: true }` | Igualdad exacta en vez de substring, en `getByRole`, `getByText`, etc. |

## 5. Strict mode: por qué Playwright te frena en vez de "adivinar"

Por defecto, si un locator resuelve a más de un elemento y la acción no admite ambigüedad (`click`, `fill`, `expect(...).toBeVisible()`), Playwright **falla el test con un error explícito** en vez de agarrar el primero y seguir. Esto se llama *strict mode*.

Esto es exactamente lo que nos pasó armando este proyecto:

```
Error: strict mode violation: locator('#cart button') resolved to 2 elements:
    1) <button class="btn btn-inverse ... dropdown-toggle"> aka getByRole('button', { name: ' 1 item(s) - $' })
    2) <button title="Remove" class="btn btn-danger btn-xs"> aka getByTitle('Remove')
```

El selector `#cart button` buscaba el botón resumen del carrito, pero también matcheaba un botón "Remove" oculto dentro de un mini-carrito desplegable que vive en el mismo contenedor. La solución fue acotar con un combinador de hijo directo:

```diff
- page.locator('#cart button')
+ page.locator('#cart > button.dropdown-toggle')
```

> **Por qué esto es una buena noticia y no un obstáculo:** en herramientas más viejas (Selenium clásico con `findElement`), un selector ambiguo simplemente devuelve el *primer* elemento que matchea, sin avisar. El test puede seguir "pasando" durante meses mientras interactúa con el elemento equivocado, hasta que ese primer elemento cambia de lugar y todo explota sin que nadie entienda por qué. El strict mode de Playwright convierte ese bug silencioso en un error inmediato y explícito, en el momento en que se escribe el test — que es el momento más barato para arreglarlo.

## 6. Checklist antes de dar un selector por bueno

1. **¿Puedo describirlo por rol + nombre accesible?** Si sí, usá `getByRole`. Es el default, no la excepción.
2. **¿El texto que uso es único en toda la página?** Si no, sumá `exact: true` o acotá con `.filter()` dentro de un contenedor padre.
3. **¿Estoy usando una clase de estilo (`btn`, `col-sm-6`) en vez de una de negocio?** Evitalo si hay alternativa — las clases de estilo cambian con cualquier rediseño visual.
4. **La pregunta que más importa:** *¿este selector sobreviviría a un rediseño visual del sitio que no cambie ninguna funcionalidad?* Si la respuesta es no, hay margen para mejorarlo.

## Ejercicio para la clase

Sin mirar el código de `pages/ProductPage.ts`, escriban un locator para agregar al carrito el producto **"Apple Cinema 30\""** desde la grilla de resultados de búsqueda, sin que matchee accidentalmente ningún otro producto de la tienda. Después comparen su solución con `SearchResultsPage.productByName()` — ¿llegaron al mismo patrón?

Como segundo desafío: revisen `pages/HomePage.ts`, `pages/ProductPage.ts` y `pages/CartPage.ts` y clasifiquen cada locator según la jerarquía de la sección 2. ¿Cuántos son CSS "por necesidad"? Si OpenCart les diera `data-testid` en cada elemento, ¿cuáles reescribirían primero?

---

Siguiente clase: [Page Object Model](clase-page-object-model.md) — cómo organizamos estos locators para que ningún test los repita.
