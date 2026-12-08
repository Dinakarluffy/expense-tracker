import { strToU8, zipSync } from 'fflate';
import { Expense } from '../types';
import { formatMonthLabel, formatWeekday } from './dateUtils';

function escapeXml(text: string): string {
  // Strip XML 1.0 invalid control characters before escaping entities
  const cleaned = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function roundINR(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}-${m}-${y}` : isoDate;
}

function inlineStrCell(ref: string, value: string, styleIndex: number): string {
  return `<c r="${ref}" t="inlineStr" s="${styleIndex}"><is><t>${escapeXml(value)}</t></is></c>`;
}

function numberCell(ref: string, value: number, styleIndex: number): string {
  return `<c r="${ref}" s="${styleIndex}"><v>${value}</v></c>`;
}

function emptyStyledCell(ref: string, styleIndex: number): string {
  return `<c r="${ref}" s="${styleIndex}"/>`;
}

function pickNumberStyle(value: number, intStyle: number, decStyle: number): number {
  return Number.isInteger(value) ? intStyle : decStyle;
}

interface SpanGroup {
  startRow: number;
  endRow: number;
  total: number;
}

function buildContiguousGroups(
  items: Expense[],
  getKey: (item: Expense) => string
): Map<number, SpanGroup> {
  const startRowToGroup = new Map<number, SpanGroup>();
  let i = 0;
  while (i < items.length) {
    const key = getKey(items[i]);
    const startRow = i + 2; // Row 1 is header
    let sum = 0;
    let j = i;
    while (j < items.length && getKey(items[j]) === key) {
      sum += items[j].amount;
      j++;
    }
    const endRow = j + 1;
    startRowToGroup.set(startRow, {
      startRow,
      endRow,
      total: roundINR(sum),
    });
    i = j;
  }
  return startRowToGroup;
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const WORKBOOK_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Expenses" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

// Built-in Excel numFmtIds: 3 = "#,##0", 4 = "#,##0.00" (prevents trailing dots like "1,608.")
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0F766E"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0FDFA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="11">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="3" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="4" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="3" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="4" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

/**
 * Generates a real .xlsx Excel workbook with vertically merged Month, Date, Day,
 * Day Total (INR), and Month Total (INR) columns across contiguous day/month rows.
 */
export function buildExpensesXLSX(expenses: Expense[]): Uint8Array {
  const active = expenses
    .filter((e) => !e.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const dayGroups = buildContiguousGroups(active, (e) => e.date);
  const monthGroups = buildContiguousGroups(active, (e) => e.date.slice(0, 7));

  // Track which style index each row uses for G (day total) & H (month total) so merged border stays uniform
  const rowDayStyle = new Map<number, number>();
  const rowMonthStyle = new Map<number, number>();
  const merges: string[] = [];

  for (const group of dayGroups.values()) {
    const style = pickNumberStyle(group.total, 5, 6);
    for (let r = group.startRow; r <= group.endRow; r++) {
      rowDayStyle.set(r, style);
    }
    if (group.endRow > group.startRow) {
      merges.push(`B${group.startRow}:B${group.endRow}`);
      merges.push(`C${group.startRow}:C${group.endRow}`);
      merges.push(`G${group.startRow}:G${group.endRow}`);
    }
  }

  for (const group of monthGroups.values()) {
    const style = pickNumberStyle(group.total, 7, 8);
    for (let r = group.startRow; r <= group.endRow; r++) {
      rowMonthStyle.set(r, style);
    }
    if (group.endRow > group.startRow) {
      merges.push(`A${group.startRow}:A${group.endRow}`);
      merges.push(`H${group.startRow}:H${group.endRow}`);
    }
  }

  let maxItemLength = 22;
  for (const item of active) {
    if (item.title.length + 4 > maxItemLength) {
      maxItemLength = Math.min(52, item.title.length + 4);
    }
  }

  const headerCells = [
    inlineStrCell('A1', 'Month', 1),
    inlineStrCell('B1', 'Date', 1),
    inlineStrCell('C1', 'Day', 1),
    inlineStrCell('D1', 'Item', 1),
    inlineStrCell('E1', 'Category', 1),
    inlineStrCell('F1', 'Amount (INR)', 1),
    inlineStrCell('G1', 'Day Total (INR)', 1),
    inlineStrCell('H1', 'Month Total (INR)', 1),
  ].join('');

  const xmlRows: string[] = [`<row r="1" ht="24" customHeight="1">${headerCells}</row>`];

  active.forEach((item, index) => {
    const rowNum = index + 2;
    const monthKey = item.date.slice(0, 7);
    const dayGroup = dayGroups.get(rowNum);
    const monthGroup = monthGroups.get(rowNum);
    const amountStyle = pickNumberStyle(item.amount, 3, 4);
    const dayStyle = rowDayStyle.get(rowNum) ?? 5;
    const monthTotalStyle = rowMonthStyle.get(rowNum) ?? 7;

    const cells = [
      monthGroup
        ? inlineStrCell(`A${rowNum}`, formatMonthLabel(monthKey), 9)
        : emptyStyledCell(`A${rowNum}`, 9),
      dayGroup
        ? inlineStrCell(`B${rowNum}`, formatDisplayDate(item.date), 10)
        : emptyStyledCell(`B${rowNum}`, 10),
      dayGroup
        ? inlineStrCell(`C${rowNum}`, formatWeekday(item.date), 10)
        : emptyStyledCell(`C${rowNum}`, 10),
      inlineStrCell(`D${rowNum}`, item.title, 2),
      inlineStrCell(`E${rowNum}`, item.category, 2),
      numberCell(`F${rowNum}`, item.amount, amountStyle),
      dayGroup
        ? numberCell(`G${rowNum}`, dayGroup.total, dayStyle)
        : emptyStyledCell(`G${rowNum}`, dayStyle),
      monthGroup
        ? numberCell(`H${rowNum}`, monthGroup.total, monthTotalStyle)
        : emptyStyledCell(`H${rowNum}`, monthTotalStyle),
    ].join('');

    xmlRows.push(`<row r="${rowNum}" ht="20" customHeight="1">${cells}</row>`);
  });

  const mergeCellsXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges
          .map((ref) => `<mergeCell ref="${ref}"/>`)
          .join('')}</mergeCells>`
      : '';

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="18" customWidth="1"/>
    <col min="2" max="2" width="14" customWidth="1"/>
    <col min="3" max="3" width="13" customWidth="1"/>
    <col min="4" max="4" width="${maxItemLength}" customWidth="1"/>
    <col min="5" max="5" width="14" customWidth="1"/>
    <col min="6" max="6" width="16" customWidth="1"/>
    <col min="7" max="7" width="18" customWidth="1"/>
    <col min="8" max="8" width="20" customWidth="1"/>
  </cols>
  <sheetData>${xmlRows.join('')}</sheetData>
  ${mergeCellsXml}
</worksheet>`;

  return zipSync({
    '[Content_Types].xml': strToU8(CONTENT_TYPES_XML),
    '_rels/.rels': strToU8(ROOT_RELS_XML),
    'xl/_rels/workbook.xml.rels': strToU8(WORKBOOK_RELS_XML),
    'xl/workbook.xml': strToU8(WORKBOOK_XML),
    'xl/styles.xml': strToU8(STYLES_XML),
    'xl/worksheets/sheet1.xml': strToU8(sheetXml),
  });
}
