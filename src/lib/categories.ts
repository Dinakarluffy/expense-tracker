export interface CategoryStyle {
  badge: string;
  bar: string;
  dot: string;
}

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Food: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  Snacks: {
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    bar: 'bg-orange-500',
    dot: 'bg-orange-500',
  },
  Travel: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
  },
  Rent: {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    bar: 'bg-indigo-500',
    dot: 'bg-indigo-500',
  },
  Home: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
  Personal: {
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    bar: 'bg-teal-500',
    dot: 'bg-teal-500',
  },
  Entertainment: {
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    bar: 'bg-purple-500',
    dot: 'bg-purple-500',
  },
  Bills: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
  },
  Shopping: {
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    bar: 'bg-violet-500',
    dot: 'bg-violet-500',
  },
  Health: {
    badge: 'bg-pink-50 text-pink-700 border-pink-200',
    bar: 'bg-pink-500',
    dot: 'bg-pink-500',
  },
  Other: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    bar: 'bg-slate-500',
    dot: 'bg-slate-400',
  },
};

const CUSTOM_PALETTE: CategoryStyle[] = [
  {
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    bar: 'bg-cyan-500',
    dot: 'bg-cyan-500',
  },
  {
    badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
    bar: 'bg-fuchsia-500',
    dot: 'bg-fuchsia-500',
  },
  {
    badge: 'bg-lime-50 text-lime-700 border-lime-200',
    bar: 'bg-lime-600',
    dot: 'bg-lime-600',
  },
  {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    bar: 'bg-blue-500',
    dot: 'bg-blue-500',
  },
];

export function getCategoryStyle(category: string): CategoryStyle {
  if (CATEGORY_STYLES[category]) {
    return CATEGORY_STYLES[category];
  }
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_PALETTE[hash % CUSTOM_PALETTE.length];
}
