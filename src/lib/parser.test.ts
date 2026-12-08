import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseQuickExpenseText, guessCategory } from './parser';
import { mergeExpenseLists } from './db';
import { buildExpensesCSV } from './exportUtils';
import { buildExpensesXLSX } from './xlsxExport';
import { Expense } from '../types';

describe('parseQuickExpenseText', () => {
  it('parses user sample lines with standalone date header and multiple hyphens', () => {
    const input = `dec1
bust ticket chennai- 220
bus ticket kilambakkam - perugudi-40
bed sheet cost - 449
clips cost-49
Snacks cost -20`;

    const result = parseQuickExpenseText(input, '2026-12-05');

    expect(result.unparsedLines).toHaveLength(0);
    expect(result.items).toHaveLength(5);

    expect(result.items[0]).toMatchObject({
      date: '2026-12-01',
      title: 'bust ticket chennai',
      amount: 220,
      category: 'Travel',
    });

    expect(result.items[1]).toMatchObject({
      date: '2026-12-01',
      title: 'bus ticket kilambakkam - perugudi',
      amount: 40,
      category: 'Travel',
    });

    expect(result.items[2]).toMatchObject({
      date: '2026-12-01',
      title: 'bed sheet cost',
      amount: 449,
      category: 'Home',
    });

    expect(result.items[3]).toMatchObject({
      date: '2026-12-01',
      title: 'clips cost',
      amount: 49,
      category: 'Home',
    });

    expect(result.items[4]).toMatchObject({
      date: '2026-12-01',
      title: 'Snacks cost',
      amount: 20,
      category: 'Snacks',
    });
  });

  it('parses inline date prefix on the same line', () => {
    const result = parseQuickExpenseText('dec1 bus ticket chennai - 220', '2026-12-05');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      date: '2026-12-01',
      title: 'bus ticket chennai',
      amount: 220,
    });
  });

  it('handles decimals, rupee symbol, and unparsed lines safely', () => {
    const result = parseQuickExpenseText('tea ₹15.50\nrandom note without price', '2026-12-05');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].amount).toBe(15.5);
    expect(result.unparsedLines).toEqual(['random note without price']);
  });
});

describe('guessCategory', () => {
  it('detects common daily categories including Rent, Snacks, Personal, Entertainment', () => {
    expect(guessCategory('auto to office')).toBe('Travel');
    expect(guessCategory('movie ticket')).toBe('Entertainment');
    expect(guessCategory('Guest PG rent')).toBe('Rent');
    expect(guessCategory('evening snacks')).toBe('Snacks');
    expect(guessCategory('2 Body Spray')).toBe('Personal');
    expect(guessCategory('biryani lunch')).toBe('Food');
    expect(guessCategory('jio recharge')).toBe('Bills');
  });
});

describe('mergeExpenseLists & CSV export', () => {
  it('keeps the newest updatedAt including tombstones and excludes deleted items from CSV', () => {
    const local: Expense[] = [
      {
        id: '1',
        date: '2026-12-01',
        title: 'bus ticket',
        amount: 220,
        category: 'Travel',
        createdAt: 100,
        updatedAt: 100,
      },
      {
        id: '2',
        date: '2026-12-01',
        title: 'snacks',
        amount: 20,
        category: 'Food',
        createdAt: 110,
        updatedAt: 200,
        deleted: true,
      },
    ];
    const remote: Expense[] = [
      {
        id: '1',
        date: '2026-12-01',
        title: 'bus ticket chennai',
        amount: 220,
        category: 'Travel',
        createdAt: 100,
        updatedAt: 300,
      },
      {
        id: '2',
        date: '2026-12-01',
        title: 'snacks',
        amount: 20,
        category: 'Food',
        createdAt: 110,
        updatedAt: 110,
      },
    ];

    const merged = mergeExpenseLists(local, remote);
    expect(merged.find((i) => i.id === '1')?.title).toBe('bus ticket chennai');
    expect(merged.find((i) => i.id === '2')?.deleted).toBe(true);

    const csv = buildExpensesCSV(merged);
    expect(csv).toContain('bus ticket chennai');
    expect(csv).not.toContain('snacks');
  });

  it('includes Day Total (INR) and Month Total (INR) columns once per day/month', () => {
    const items: Expense[] = [
      {
        id: '1',
        date: '2026-11-30',
        title: 'Dinner',
        amount: 150,
        category: 'Food',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: '2',
        date: '2026-12-04',
        title: 'Bus Ticket 1',
        amount: 40,
        category: 'Travel',
        createdAt: 2,
        updatedAt: 2,
      },
      {
        id: '3',
        date: '2026-12-04',
        title: 'Guest PG rent',
        amount: 400,
        category: 'Home',
        createdAt: 3,
        updatedAt: 3,
      },
      {
        id: '4',
        date: '2026-12-05',
        title: 'Bed Sheet',
        amount: 449,
        category: 'Home',
        createdAt: 4,
        updatedAt: 4,
      },
      {
        id: '5',
        date: '2026-12-05',
        title: 'Clips',
        amount: 49,
        category: 'Home',
        createdAt: 5,
        updatedAt: 5,
      },
    ];

    const lines = buildExpensesCSV(items).split('\n');
    expect(lines[0]).toBe(
      'Month,Date,Day,Item,Category,Amount (INR),Day Total (INR),Month Total (INR)'
    );
    expect(lines[1]).toBe('November 2026,2026-11-30,Monday,Dinner,Food,150,150,150');
    expect(lines[2]).toBe(
      'December 2026,2026-12-04,Friday,Bus Ticket 1,Travel,40,440,938'
    );
    expect(lines[3]).toBe(',,,Guest PG rent,Home,400,,');
    expect(lines[4]).toBe(',2026-12-05,Saturday,Bed Sheet,Home,449,498,');
    expect(lines[5]).toBe(',,,Clips,Home,49,,');
  });

  it('generates an XLSX workbook with vertically merged Month, Date, Day, Day Total, and Month Total cells', () => {
    const items: Expense[] = [
      {
        id: '1',
        date: '2026-12-04',
        title: 'Bus Ticket - 1',
        amount: 40,
        category: 'Travel',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: '2',
        date: '2026-12-04',
        title: 'Bus Ticket - 2',
        amount: 15,
        category: 'Travel',
        createdAt: 2,
        updatedAt: 2,
      },
      {
        id: '3',
        date: '2026-12-04',
        title: 'Guest PG rent',
        amount: 400,
        category: 'Home',
        createdAt: 3,
        updatedAt: 3,
      },
      {
        id: '4',
        date: '2026-12-05',
        title: 'Bed Sheet',
        amount: 449,
        category: 'Home',
        createdAt: 4,
        updatedAt: 4,
      },
      {
        id: '5',
        date: '2026-12-05',
        title: 'Clips',
        amount: 49,
        category: 'Home',
        createdAt: 5,
        updatedAt: 5,
      },
    ];

    const xlsxBytes = buildExpensesXLSX(items);
    const unzipped = unzipSync(xlsxBytes);

    expect(unzipped['[Content_Types].xml']).toBeDefined();
    expect(unzipped['xl/workbook.xml']).toBeDefined();
    expect(unzipped['xl/styles.xml']).toBeDefined();

    const sheetXml = strFromU8(unzipped['xl/worksheets/sheet1.xml']);
    // Column A (Month) merged across rows 2..6 showing December 2026
    expect(sheetXml).toContain('<mergeCell ref="A2:A6"/>');
    expect(sheetXml).toContain('<c r="A2" t="inlineStr" s="9"><is><t>December 2026</t></is></c>');
    // Dec 4 spans rows 2..4 -> Date (B2:B4), Day (C2:C4), Day Total (G2:G4 = 455)
    expect(sheetXml).toContain('<mergeCell ref="B2:B4"/>');
    expect(sheetXml).toContain('<mergeCell ref="C2:C4"/>');
    expect(sheetXml).toContain('<c r="B2" t="inlineStr" s="10"><is><t>04-12-2026</t></is></c>');
    expect(sheetXml).toContain('<c r="C2" t="inlineStr" s="10"><is><t>Friday</t></is></c>');
    expect(sheetXml).toContain('<mergeCell ref="G2:G4"/>');
    expect(sheetXml).toContain('<c r="G2" s="5"><v>455</v></c>');
    // Dec 5 spans rows 5..6 -> Date (B5:B6), Day (C5:C6), Day Total (G5:G6 = 498)
    expect(sheetXml).toContain('<mergeCell ref="B5:B6"/>');
    expect(sheetXml).toContain('<mergeCell ref="C5:C6"/>');
    expect(sheetXml).toContain('<c r="B5" t="inlineStr" s="10"><is><t>05-12-2026</t></is></c>');
    expect(sheetXml).toContain('<c r="C5" t="inlineStr" s="10"><is><t>Saturday</t></is></c>');
    expect(sheetXml).toContain('<mergeCell ref="G5:G6"/>');
    expect(sheetXml).toContain('<c r="G5" s="5"><v>498</v></c>');
    // Dec 2026 spans rows 2..6 -> Month Total merged H2:H6 (value 953)
    expect(sheetXml).toContain('<mergeCell ref="H2:H6"/>');
    expect(sheetXml).toContain('<c r="H2" s="7"><v>953</v></c>');

    // Ensure every XML part in the .xlsx has balanced opening/closing tags (no mismatched tags)
    for (const [name, bytes] of Object.entries(unzipped)) {
      if (!name.endsWith('.xml') && !name.endsWith('.rels')) continue;
      const xml = strFromU8(bytes);
      const stack: string[] = [];
      const tagRegex = /<(\/?)([A-Za-z0-9_:-]+)(?:\s+[^<>]*?)?(\/?)>/g;
      let match: RegExpExecArray | null;
      while ((match = tagRegex.exec(xml)) !== null) {
        const [, isClose, tagName, isSelfClose] = match;
        if (isSelfClose === '/') continue;
        if (isClose === '/') {
          expect(stack.pop()).toBe(tagName);
        } else {
          stack.push(tagName);
        }
      }
      expect(stack).toEqual([]);
    }
  });
});
