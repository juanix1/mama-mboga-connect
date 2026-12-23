export const supportedLanguages = [
  { code: 'en', label: 'English', native: 'English', dir: 'ltr' },
  { code: 'sw', label: 'Kiswahili', native: 'Kiswahili', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', native: 'العربية', dir: 'rtl' },
];
export const isSupportedLanguage = value => supportedLanguages.some(language => language.code === value);
