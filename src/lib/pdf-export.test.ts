import { describe, expect, it } from 'vitest';
import abrilFixture from '../../tests/fixtures/abril_golden.json';
import type { ParseResult } from './types';
import { createPlanPdfBytes } from './pdf-export';
import { createShoppingPdfBytes } from './shopping-export';
import { normalizeShoppingItem } from './shopping';
import { buildExportPayload } from './utils';
import { createDefaultWeekConfig } from './utils';

async function extractPages(bytes: Uint8Array): Promise<string[]> {
  if (!('DOMMatrix' in globalThis)) {
    Object.defineProperty(globalThis, 'DOMMatrix', {
      configurable: true,
      value: class DOMMatrix {
        a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
        multiplySelf() { return this; }
        preMultiplySelf() { return this; }
        translateSelf() { return this; }
        scaleSelf() { return this; }
        rotateSelf() { return this; }
        invertSelf() { return this; }
        transformPoint(point: { x?: number; y?: number }) { return { x: point.x ?? 0, y: point.y ?? 0 }; }
      },
    });
  }
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map(item => 'str' in item ? item.str : '').join(' '));
  }
  await document.destroy();
  return pages;
}

async function extractText(bytes: Uint8Array): Promise<string> {
  return (await extractPages(bytes)).join('\n');
}

describe('PDF plan export', () => {
  it('creates a readable PDF with all selected meals and ingredients', async () => {
    const bytes = createPlanPdfBytes({
      generated_at: '2026-09-01T00:00:00.000Z',
      days: [{
        day: 1,
        diet: 'DIETA 1',
        meals: [
          { type: 'ALMUERZO', option: 'Opción tostada', ingredients: ['Pan integral', 'Aceite de oliva'] },
          { type: 'COMIDA', option: 'Opción arroz', ingredients: ['100 g arroz', '2 huevos'] },
          { type: 'MERIENDA', option: 'Opción yogur', ingredients: ['Yogur natural'] },
          { type: 'CENA', option: 'Opción pescado', ingredients: ['Merluza', 'Verduras'] },
        ],
      }],
    }, 'Plan prueba');
    const content = new TextDecoder('latin1').decode(bytes);
    const extracted = await extractText(bytes);

    expect(content.startsWith('%PDF-1.4')).toBe(true);
    expect(content).toContain('/Type /Page');
    expect(content).toContain('Plan prueba');
    expect(extracted).toContain('Dia 1');
    expect(extracted).toContain('DIETA 1');
    expect(extracted).toContain('ALMUERZO');
    expect(extracted).toContain('COMIDA');
    expect(extracted).toContain('MERIENDA');
    expect(extracted).toContain('CENA');
    expect(extracted).toContain('Opción tostada');
    expect(extracted).toContain('Opción arroz');
    expect(extracted).toContain('Opción yogur');
    expect(extracted).toContain('Opción pescado');
    expect(extracted).toContain('Pan integral');
    expect(extracted).toContain('Aceite de oliva');
    expect(extracted).toContain('100 g arroz');
    expect(extracted).toContain('2 huevos');
    expect(extracted).toContain('Yogur natural');
    expect(extracted).toContain('Merluza');
    expect(extracted).toContain('Verduras');
    expect(content).toContain('COMIDA');
    expect(content).toContain(' re f');
    expect(content).toContain(' re S');
    expect(content).toContain('Pagina 1');
  });

  it('exports the real ABRIL fixture with seven days and every meal type readable', async () => {
    const payload = buildExportPayload(abrilFixture as ParseResult, createDefaultWeekConfig());
    const bytes = createPlanPdfBytes(payload, 'ABRIL');
    const extracted = await extractText(bytes);

    for (const day of [1, 2, 3, 4, 5, 6, 7]) expect(extracted).toContain(`Dia ${day}`);
    for (const meal of ['ALMUERZO', 'COMIDA', 'MERIENDA', 'CENA']) expect(extracted).toContain(meal);
    expect(extracted).toContain('DIETA 1');
    expect(extracted).toContain('DIETA 2');
    expect(extracted).toContain('Barra de Pan');
    expect(extracted).toContain('NUGGETS HEALTHY');
    expect(extracted).toContain('Garbanzos');
  });

  it('moves a complete day to the next page instead of splitting its table', async () => {
    const meal = (name: string, rows: number) => ({
      type: name,
      option: `Opción ${name}`,
      ingredients: Array.from({ length: rows }, (_, index) => `${name} ingrediente ${index + 1}`),
    });
    const bytes = createPlanPdfBytes({
      generated_at: '2026-09-01T00:00:00.000Z',
      days: [
        { day: 1, diet: 'DIETA 1', meals: [meal('COMIDA', 12)] },
        { day: 2, diet: 'DIETA 2', meals: [meal('ALMUERZO', 5), meal('CENA', 5)] },
      ],
    });
    const pages = await extractPages(bytes);

    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain('Dia 1');
    expect(pages[0]).not.toContain('Dia 2');
    expect(pages[1]).toContain('Dia 2');
    expect(pages[1]).toContain('ALMUERZO ingrediente 1');
    expect(pages[1]).toContain('CENA ingrediente 5');
    expect(pages[1]).not.toContain('continuacion');
  });
});

describe('PDF shopping list export', () => {
  it('lists every product under its category with its quantity and checked state', async () => {
    const items = [
      normalizeShoppingItem({ name: 'manzana', quantity: 1.5, unit: 'kg', count: 1 }),
      normalizeShoppingItem({ name: 'yogur natural', quantity: 4, unit: 'unidades', count: 1, checked: true }),
      normalizeShoppingItem({ name: 'arroz', quantity: 500, unit: 'g', count: 1 }),
    ];
    const text = await extractText(createShoppingPdfBytes('Compra semana', items, new Date('2026-12-10T12:00:00Z')));

    expect(text).toContain('Compra semana');
    expect(text).toContain('3 productos');
    expect(text).toContain('FRUTA Y VERDURA · 1');
    expect(text).toContain('LÁCTEOS Y HUEVOS · 1');
    expect(text).toContain('DESPENSA · 1');
    expect(text).toMatch(/Manzana\s+1,5 kg/);
    expect(text).toContain('Yogur natural');
    expect(text).toContain('500 g');
    expect(text.indexOf('FRUTA Y VERDURA')).toBeLessThan(text.indexOf('LÁCTEOS'));
  });

  it('continues long lists on new pages without losing products', async () => {
    const items = Array.from({ length: 80 }, (_, index) => normalizeShoppingItem({ name: `producto ${index + 1}`, quantity: 1, unit: 'unidad', count: 1, category: 'Otros' }));
    const pages = await extractPages(createShoppingPdfBytes('Larga', items));

    expect(pages.length).toBeGreaterThan(1);
    expect(pages[1]).toContain('OTROS (continuacion)');
    for (let index = 1; index <= 80; index += 1) expect(pages.join('\n')).toMatch(new RegExp(`Producto ${index}\\b`));
  });
});
