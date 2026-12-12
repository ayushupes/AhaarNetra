import { AppProvider, useApp } from './AppContext';

export const LanguageProvider = AppProvider;

export const useLanguage = () => {
  const { lang, setLang, t } = useApp();
  return { lang, setLang, t };
};
