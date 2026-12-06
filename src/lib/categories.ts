export interface CategoryStyle {
  badge: string;
  bar: string;
  dot: string;
}

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Food: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
    bar: 'bg-amber-400',
    dot: 'bg-amber-400',
  },
  Snacks: {
    badge: 'bg-orange-500/15 text-orange-300 border-orange-400/25',
    bar: 'bg-orange-400',
    dot: 'bg-orange-400',
  },
  Travel: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
    bar: 'bg-sky-400',
    dot: 'bg-sky-400',
  },
  Rent: {
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
    bar: 'bg-indigo-400',
    dot: 'bg-indigo-400',
  },
  Home: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
    bar: 'bg-emerald-400',
    dot: 'bg-emerald-400',
  },
  Personal: {
    badge: 'bg-teal-500/15 text-teal-300 border-teal-400/25',
    bar: 'bg-teal-400',
    dot: 'bg-teal-400',
  },
  Entertainment: {
    badge: 'bg-purple-500/15 text-purple-300 border-purple-400/25',
    bar: 'bg-purple-400',
    dot: 'bg-purple-400',
  },
  Bills: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-400/25',
    bar: 'bg-rose-400',
    dot: 'bg-rose-400',
  },
  Shopping: {
    badge: 'bg-violet-500/15 text-violet-300 border-violet-400/25',
    bar: 'bg-violet-400',
    dot: 'bg-violet-400',
  },
  Health: {
    badge: 'bg-pink-500/15 text-pink-300 border-pink-400/25',
    bar: 'bg-pink-400',
    dot: 'bg-pink-400',
  },
  Other: {
    badge: 'bg-white/10 text-slate-300 border-white/15',
    bar: 'bg-slate-400',
    dot: 'bg-slate-400',
  },
};

const CUSTOM_PALETTE: CategoryStyle[] = [
  {
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25',
    bar: 'bg-cyan-400',
    dot: 'bg-cyan-400',
  },
  {
    badge: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/25',
    bar: 'bg-fuchsia-400',
    dot: 'bg-fuchsia-400',
  },
  {
    badge: 'bg-lime-500/15 text-lime-300 border-lime-400/25',
    bar: 'bg-lime-400',
    dot: 'bg-lime-400',
  },
  {
    badge: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
    bar: 'bg-blue-400',
    dot: 'bg-blue-400',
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
