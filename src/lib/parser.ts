import { ExpenseCategory, ParsedExpenseLine } from '../types';

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

// Ordered from most specific to general (e.g., "movie ticket" -> Entertainment before Travel "ticket")
const CATEGORY_RULES: Array<[ExpenseCategory, RegExp]> = [
  [
    'Entertainment',
    /\b(movie|movies|cinema|pvr|inox|ags|bookmyshow|imax|theatre|theater|film|netflix|spotify|prime|hotstar|outing|concert|turf|game|bowling)\b/i,
  ],
  [
    'Rent',
    /\b(rent|pg|hostel|room\s*rent|deposit|advance)\b/i,
  ],
  [
    'Snacks',
    /\b(snack|snacks|tea|coffee|chai|biscuit|biscuits|juice|bakery|puff|samosa|vada|bonda|chips|chocolate|ice\s*cream|shake|cool\s*drink|soda)\b/i,
  ],
  [
    'Travel',
    /\b(bus|train|metro|auto|cab|taxi|uber|ola|rapido|petrol|diesel|fuel|ticket|flight|toll|parking|pass|kilambakkam|perungudi|perugudi)\b/i,
  ],
  [
    'Food',
    /\b(lunch|dinner|breakfast|food|meal|meals|biryani|dosa|idli|parotta|rice|hotel|mess|canteen|swiggy|zomato|water|fruit|fruits|milk|curd|bread|egg|eggs|chicken|grocery|groceries|veg|vegetable)\b/i,
  ],
  [
    'Personal',
    /\b(body\s*spray|spray|deo|deodorant|perfume|soap|shampoo|conditioner|facewash|face\s*wash|cream|lotion|toothpaste|toothbrush|razor|shave|haircut|salon|barber|laundry|ironing|grooming)\b/i,
  ],
  [
    'Home',
    /\b(bed\s*sheet|bedsheet|pillow|blanket|towel|bucket|mug|detergent|mop|broom|clips|clip|hanger|utensil|kitchen|bulb|lock|mat|curtain|room)\b/i,
  ],
  [
    'Bills',
    /\b(recharge|wifi|internet|broadband|electricity|eb|bill|gas|cylinder|mobile|jio|airtel|vi|bsnl|subscription)\b/i,
  ],
  [
    'Health',
    /\b(medicine|medicines|tablet|tablets|pharmacy|medical|doctor|hospital|clinic|checkup|lab|scan|gym)\b/i,
  ],
  [
    'Shopping',
    /\b(shirt|tshirt|t-shirt|pant|jeans|shoe|shoes|slipper|sandal|bag|backpack|amazon|flipkart|myntra|watch|earphone|charger|cable|cover|glass)\b/i,
  ],
];

export function guessCategory(title: string): ExpenseCategory {
  for (const [category, pattern] of CATEGORY_RULES) {
    if (pattern.test(title)) {
      return category;
    }
  }
  return 'Other';
}

function isValidDayInMonth(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

function buildDateKey(year: number, month: number, day: number): string | null {
  if (!isValidDayInMonth(year, month, day)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Attempts to parse a standalone date header line like:
 * - "dec1", "dec 1", "1 dec", "december 1 2026"
 * - "2026-12-01", "01/12/2026", "01-12-2026"
 */
export function parseStandaloneDateLine(line: string, fallbackYear: number): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // ISO: YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    return buildDateKey(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return buildDateKey(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  // Month + Day (optional year): "dec1", "dec 1", "dec 1, 2026"
  const mdyMatch = trimmed.match(/^([a-zA-Z]+)\s*[-]?\s*(\d{1,2})(?:[,\s]+(\d{4}))?$/);
  if (mdyMatch) {
    const month = MONTHS[mdyMatch[1].toLowerCase()];
    if (month) {
      const year = mdyMatch[3] ? Number(mdyMatch[3]) : fallbackYear;
      return buildDateKey(year, month, Number(mdyMatch[2]));
    }
  }

  // Day + Month (optional year): "1 dec", "1st dec 2026"
  const dmyTextMatch = trimmed.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)(?:[,\s]+(\d{4}))?$/);
  if (dmyTextMatch) {
    const month = MONTHS[dmyTextMatch[2].toLowerCase()];
    if (month) {
      const year = dmyTextMatch[3] ? Number(dmyTextMatch[3]) : fallbackYear;
      return buildDateKey(year, month, Number(dmyTextMatch[1]));
    }
  }

  return null;
}

/**
 * Strips an optional leading month-day prefix on the same line, e.g.:
 * "dec1 bus ticket chennai - 220" -> { dateKey: "2026-12-01", rest: "bus ticket chennai - 220" }
 */
function extractLeadingDatePrefix(
  line: string,
  fallbackYear: number
): { dateKey: string | null; rest: string } {
  const trimmed = line.trim();

  // ISO prefix: "2026-12-01 bus ticket - 220"
  const isoPrefix = trimmed.match(/^(\d{4}-\d{1,2}-\d{1,2})[:\s-]+(.+)$/);
  if (isoPrefix) {
    const parsed = parseStandaloneDateLine(isoPrefix[1], fallbackYear);
    if (parsed) return { dateKey: parsed, rest: isoPrefix[2].trim() };
  }

  // Month+Day prefix: "dec1 bus ticket - 220" or "dec 1: snacks - 20"
  const mdyPrefix = trimmed.match(/^([a-zA-Z]{3,9})\s*(\d{1,2})(?:[:,\s-]+)(.+)$/);
  if (mdyPrefix) {
    const month = MONTHS[mdyPrefix[1].toLowerCase()];
    if (month) {
      const parsed = buildDateKey(fallbackYear, month, Number(mdyPrefix[2]));
      if (parsed) return { dateKey: parsed, rest: mdyPrefix[3].trim() };
    }
  }

  return { dateKey: null, rest: trimmed };
}

/**
 * Parses multi-line quick notes such as:
 *   dec1
 *   bus ticket chennai - 220
 *   bus ticket kilambakkam - perugudi-40
 *   bed sheet cost - 449
 *   clips cost-49
 *   Snacks cost -20
 */
export function parseQuickExpenseText(
  input: string,
  defaultDateKey: string
): { items: ParsedExpenseLine[]; unparsedLines: string[] } {
  const fallbackYear = Number(defaultDateKey.slice(0, 4)) || new Date().getFullYear();
  let activeDate = defaultDateKey;
  const items: ParsedExpenseLine[] = [];
  const unparsedLines: string[] = [];

  const lines = input.split(/\r?\n/);

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;

    const standaloneDate = parseStandaloneDateLine(line, fallbackYear);
    if (standaloneDate) {
      activeDate = standaloneDate;
      return;
    }

    const { dateKey: lineDatePrefix, rest } = extractLeadingDatePrefix(line, fallbackYear);
    const effectiveDate = lineDatePrefix ?? activeDate;
    if (lineDatePrefix) {
      activeDate = lineDatePrefix;
    }

    // Extract the trailing price after optional separator (-, –, :, =, ₹, Rs)
    // Handles "kilambakkam - perugudi-40" by matching the LAST separator + amount at end of line.
    const amountMatch = rest.match(
      /^(.*?)(?:\s*[-–:=]\s*|\s+)(?:₹|rs\.?|inr)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:₹|rs\.?|\/-)?$/i
    );

    if (!amountMatch) {
      unparsedLines.push(rawLine);
      return;
    }

    const title = amountMatch[1].replace(/[-–:=]+$/, '').trim();
    const numericAmount = Number(amountMatch[2].replace(/,/g, ''));

    if (!title || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      unparsedLines.push(rawLine);
      return;
    }

    items.push({
      lineNumber: index + 1,
      raw: rawLine,
      date: effectiveDate,
      title,
      amount: Math.round(numericAmount * 100) / 100,
      category: guessCategory(title),
    });
  });

  return { items, unparsedLines };
}
