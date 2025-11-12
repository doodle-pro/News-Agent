import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date): string {
  const d = new Date(date);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export function getSentimentColor(sentiment: string): string {
  switch (sentiment) {
    case 'positive':
      return 'text-green-600 bg-green-50';
    case 'negative':
      return 'text-red-600 bg-red-50';
    default:
      return 'text-gray-600 bg-gray-50';
  }
}

export function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'text-red-700 bg-red-100';
    case 'high':
      return 'text-orange-700 bg-orange-100';
    case 'medium':
      return 'text-yellow-700 bg-yellow-100';
    default:
      return 'text-blue-700 bg-blue-100';
  }
}

const CATEGORY_COLOR_MAP: Record<string, string> = {
  'global affairs': 'bg-indigo-50 text-indigo-700',
  'business & markets': 'bg-emerald-50 text-emerald-700',
  'science & innovation': 'bg-sky-50 text-sky-700',
  'society & culture': 'bg-rose-50 text-rose-700',
  'environment & climate': 'bg-amber-50 text-amber-700',
};

const CATEGORY_COLORS = [
  'bg-indigo-50 text-indigo-700',
  'bg-emerald-50 text-emerald-700',
  'bg-sky-50 text-sky-700',
  'bg-rose-50 text-rose-700',
  'bg-amber-50 text-amber-700',
  'bg-purple-50 text-purple-700',
  'bg-teal-50 text-teal-700',
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getCategoryColor(category?: string | null): string {
  if (!category) {
    return 'bg-gray-100 text-gray-700';
  }

  const key = category.toLowerCase();
  if (CATEGORY_COLOR_MAP[key]) {
    return CATEGORY_COLOR_MAP[key];
  }

  const index = hashString(key) % CATEGORY_COLORS.length;
  return CATEGORY_COLORS[index];
}
