import { CourseCategory, RoomId, TeamColorKey } from '../types/schedule';

export interface TeamPalette {
  bg: string;
  bgSoft: string;
  text: string;
  border: string;
  badge: string;
  bar: string;
  dot: string;
}

export const TEAM_PALETTES: Record<TeamColorKey, TeamPalette> = {
  blue: {
    bg: 'bg-blue-600',
    bgSoft: 'bg-blue-50/90',
    text: 'text-blue-800',
    border: 'border-blue-200',
    badge: 'bg-blue-600 text-white',
    bar: 'bg-blue-500',
    dot: 'bg-blue-500',
  },
  emerald: {
    bg: 'bg-emerald-600',
    bgSoft: 'bg-emerald-50/90',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    badge: 'bg-emerald-600 text-white',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
  amber: {
    bg: 'bg-amber-500',
    bgSoft: 'bg-amber-50/90',
    text: 'text-amber-900',
    border: 'border-amber-200',
    badge: 'bg-amber-500 text-white',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  violet: {
    bg: 'bg-violet-600',
    bgSoft: 'bg-violet-50/90',
    text: 'text-violet-800',
    border: 'border-violet-200',
    badge: 'bg-violet-600 text-white',
    bar: 'bg-violet-500',
    dot: 'bg-violet-500',
  },
  rose: {
    bg: 'bg-rose-600',
    bgSoft: 'bg-rose-50/90',
    text: 'text-rose-800',
    border: 'border-rose-200',
    badge: 'bg-rose-600 text-white',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
  },
  cyan: {
    bg: 'bg-cyan-600',
    bgSoft: 'bg-cyan-50/90',
    text: 'text-cyan-800',
    border: 'border-cyan-200',
    badge: 'bg-cyan-600 text-white',
    bar: 'bg-cyan-500',
    dot: 'bg-cyan-500',
  },
  indigo: {
    bg: 'bg-indigo-600',
    bgSoft: 'bg-indigo-50/90',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    badge: 'bg-indigo-600 text-white',
    bar: 'bg-indigo-500',
    dot: 'bg-indigo-500',
  },
  teal: {
    bg: 'bg-teal-600',
    bgSoft: 'bg-teal-50/90',
    text: 'text-teal-800',
    border: 'border-teal-200',
    badge: 'bg-teal-600 text-white',
    bar: 'bg-teal-500',
    dot: 'bg-teal-500',
  },
};

export const TEAM_COLOR_KEYS: TeamColorKey[] = [
  'blue',
  'emerald',
  'amber',
  'violet',
  'rose',
  'cyan',
  'indigo',
  'teal',
];

export function getTeamPalette(color?: TeamColorKey): TeamPalette {
  return TEAM_PALETTES[color ?? 'blue'] ?? TEAM_PALETTES.blue;
}

export function getCategoryChipStyle(cat: CourseCategory): string {
  switch (cat) {
    case '버신10':
      return 'bg-sky-100 text-sky-900 border-sky-200';
    case '버신5':
      return 'bg-lime-100 text-lime-900 border-lime-200';
    case '택양':
      return 'bg-orange-100 text-orange-900 border-orange-200';
    case '택경':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case '버심':
      return 'bg-yellow-100 text-yellow-900 border-yellow-300';
    case '법정':
      return 'bg-red-100 text-red-900 border-red-200';
    case '버기':
    case '일기':
    case '화기':
      return 'bg-stone-100 text-stone-800 border-stone-300';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-200';
  }
}

export function getRoomMeta(room: RoomId): { short: string; sub: string; accent: string } {
  switch (room) {
    case '1강의실':
      return { short: '1강의실', sub: '택시 합반 A', accent: 'text-orange-700 bg-orange-50 border-orange-200' };
    case '2강의실':
      return { short: '2강의실', sub: '택시 합반 B', accent: 'text-orange-700 bg-orange-50 border-orange-200' };
    case '3강의실':
      return { short: '3강의실', sub: '추가택시·단기', accent: 'text-slate-700 bg-slate-100 border-slate-200' };
    case '4강의실':
      return { short: '4강의실', sub: '버스 2순위·단기', accent: 'text-blue-700 bg-blue-50 border-blue-200' };
    case '관제동':
      return { short: '관제동', sub: '버스양성 1순위', accent: 'text-indigo-800 bg-indigo-50 border-indigo-200' };
  }
}
