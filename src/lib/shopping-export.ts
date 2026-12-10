import {
  COLORS, CONTENT_WIDTH, FIRST_PAGE_START_Y, FOOTER_TOP, MARGIN, PAGE_START_Y,
  assemblePdf, documentHeader, fillRect, strokeLine, strokeRect, textCommand, wrapText,
} from './pdf-export';
import { SHOPPING_CATEGORIES } from './shopping';
import type { ShoppingListItem } from './types';
import { downloadBlob, fileSlug, formatQuantity } from './utils';

const QUANTITY_X = MARGIN + CONTENT_WIDTH - 130;
const CATEGORY_HEIGHT = 22;
const LINE_HEIGHT = 12;
const ROW_PADDING = 6;

/** A printable shopping list: one red bar per category, a tick box per product, checked ones greyed out. */
export function createShoppingPdfBytes(name: string, items: ShoppingListItem[], generatedAt = new Date()): Uint8Array {
  const pages: string[] = [];
  const count = `${items.length} ${items.length === 1 ? 'producto' : 'productos'}`;
  let content = documentHeader(name, `Lista de la compra · ${generatedAt.toLocaleDateString('es-ES')} · ${count}`);
  let y = FIRST_PAGE_START_Y;

  function newPage(): void {
    pages.push(content);
    content = '';
    y = PAGE_START_Y;
  }

  function drawCategory(label: string): void {
    content += fillRect(MARGIN, y - CATEGORY_HEIGHT, CONTENT_WIDTH, CATEGORY_HEIGHT, COLORS.red);
    content += textCommand(label, MARGIN + 10, y - 15, 10, 'F2', COLORS.white);
    y -= CATEGORY_HEIGHT;
  }

  function drawItem(item: ShoppingListItem, index: number, category: string): void {
    const nameLines = wrapText(item.name.charAt(0).toUpperCase() + item.name.slice(1), 56);
    const quantityLines = wrapText(formatQuantity(item.quantity, item.unit), 24);
    const height = Math.max(nameLines.length, quantityLines.length) * LINE_HEIGHT + ROW_PADDING * 2;
    if (y - height < FOOTER_TOP) {
      newPage();
      drawCategory(`${category} (continuacion)`);
    }
    const bottom = y - height;
    const color = item.checked ? COLORS.muted : COLORS.ink;
    content += fillRect(MARGIN, bottom, CONTENT_WIDTH, height, index % 2 === 0 ? COLORS.row : COLORS.rowAlt);
    content += strokeRect(MARGIN, bottom, CONTENT_WIDTH, height, COLORS.border, 0.4);
    const boxX = MARGIN + 10;
    const boxY = y - ROW_PADDING - 9.5;
    content += strokeRect(boxX, boxY, 9, 9, color, 0.8);
    if (item.checked) {
      content += strokeLine(boxX + 1.5, boxY + 4.5, boxX + 3.8, boxY + 1.8, COLORS.red, 1.4);
      content += strokeLine(boxX + 3.8, boxY + 1.8, boxX + 8.5, boxY + 8.5, COLORS.red, 1.4);
    }
    nameLines.forEach((line, lineIndex) => {
      content += textCommand(line, MARGIN + 28, y - ROW_PADDING - 9 - lineIndex * LINE_HEIGHT, 10, 'F1', color);
    });
    quantityLines.forEach((line, lineIndex) => {
      content += textCommand(line, QUANTITY_X, y - ROW_PADDING - 9 - lineIndex * LINE_HEIGHT, 10, 'F2', color);
    });
    y = bottom;
  }

  if (!items.length) content += textCommand('La lista esta vacia.', MARGIN, y - 12, 10, 'F1', COLORS.muted);

  for (const category of SHOPPING_CATEGORIES) {
    const categoryItems = items.filter(item => item.category === category);
    if (!categoryItems.length) continue;
    // Keep a category bar together with at least its first product.
    if (y - CATEGORY_HEIGHT - 30 < FOOTER_TOP) newPage();
    drawCategory(`${category.toUpperCase()} · ${categoryItems.length}`);
    categoryItems.forEach((item, index) => drawItem(item, index, category.toUpperCase()));
    y -= 12;
  }

  pages.push(content);
  return assemblePdf(pages);
}

export function downloadShoppingPdf(name: string, items: ShoppingListItem[]): void {
  const blob = new Blob([createShoppingPdfBytes(name, items)], { type: 'application/pdf' });
  downloadBlob(blob, `${fileSlug(name) || 'lista'}.pdf`);
}
