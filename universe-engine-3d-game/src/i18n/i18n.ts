// Tiny i18n engine: 12 JSON locale files, RTL/LTR switching, {0} style params.

const modules = import.meta.glob('./locales/*.json', { eager: true, import: 'default' }) as Record<
  string,
  Record<string, string>
>;

export interface LangInfo {
  code: string;
  name: string;
  rtl?: boolean;
}

export const LANGUAGES: LangInfo[] = [
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' },
  { code: 'ru', name: 'Русский' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'zh', name: '简体中文' },
  { code: 'tr', name: 'Türkçe' },
];

const dicts: Record<string, Record<string, string>> = {};
for (const path in modules) {
  const code = path.match(/\/([a-z]+)\.json$/)?.[1];
  if (code) dicts[code] = modules[path];
}

let current = 'en';

export function detectLanguage(): string {
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return LANGUAGES.some((l) => l.code === nav) ? nav : 'en';
}

export function getLanguage() {
  return current;
}

export function isRTL() {
  return !!LANGUAGES.find((l) => l.code === current)?.rtl;
}

export function setLanguage(code: string) {
  if (!dicts[code]) code = 'en';
  current = code;
  document.documentElement.lang = code;
  document.documentElement.dir = isRTL() ? 'rtl' : 'ltr';
}

export function t(key: string, ...args: (string | number)[]): string {
  let s = dicts[current]?.[key] ?? dicts.en?.[key] ?? key;
  for (let i = 0; i < args.length; i++) s = s.split(`{${i}}`).join(String(args[i]));
  return s;
}
