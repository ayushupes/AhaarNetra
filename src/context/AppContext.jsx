import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { SUPPORTED_LANGUAGES, translations } from '../translations/translations';
import { isSoundEnabled, setSoundEnabledPref } from '../utils/feedback';
import { adjustWaterForDate, getWaterByDate } from '../utils/intakeStorage';
import { initAppTelemetry } from '../utils/analytics';
import { supabaseSignOut } from '../services/supabaseClient';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem('aahar_lang');
    if (saved) return saved;
    const browserLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return translations[browserLang] ? browserLang : 'en';
  });

  const [theme, setThemeState] = useState('dark');
  const [jurisdiction, setJurisdictionState] = useState(
    () => localStorage.getItem('aahar_jurisdiction') || 'FSSAI'
  );
  const [textSize, setTextSizeState] = useState(
    () => localStorage.getItem('aahar_text_size') || 'normal'
  );
  const [reducedMotion, setReducedMotionState] = useState(
    () => localStorage.getItem('aahar_reduced_motion') === 'true'
  );
  const [goal, setGoalState] = useState(
    () => localStorage.getItem('aahar_goal') || 'build_muscle'
  );
  const [soundEnabled, setSoundEnabledState] = useState(() => isSoundEnabled());
  const [todayWaterMl, setTodayWaterMl] = useState(() => getWaterByDate());
  const [intakeVersion, setIntakeVersion] = useState(0);

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [compareBasket, setCompareBasket] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('aahar_compare_basket') || '[]');
    } catch {
      return [];
    }
  });

  const setLang = useCallback((next) => {
    setLangState(next);
    localStorage.setItem('aahar_lang', next);
  }, []);

  const setTheme = useCallback(() => {
    setThemeState('dark');
    localStorage.setItem('aahar_theme', 'dark');
  }, []);

  const setGoal = useCallback((next) => {
    setGoalState(next);
    localStorage.setItem('aahar_goal', next);
  }, []);

  const setJurisdiction = useCallback((next) => {
    setJurisdictionState(next);
    localStorage.setItem('aahar_jurisdiction', next);
  }, []);

  const setTextSize = useCallback((next) => {
    setTextSizeState(next);
    localStorage.setItem('aahar_text_size', next);
  }, []);

  const setReducedMotion = useCallback((next) => {
    setReducedMotionState(Boolean(next));
    localStorage.setItem('aahar_reduced_motion', String(Boolean(next)));
  }, []);

  const setSoundEnabled = useCallback((next) => {
    const val = Boolean(next);
    setSoundEnabledState(val);
    setSoundEnabledPref(val);
  }, []);

  const adjustWater = useCallback(
    (deltaMl) => {
      const nextVal = adjustWaterForDate(deltaMl);
      setTodayWaterMl(nextVal);
      setIntakeVersion((v) => v + 1);
      if (user) {
        api
          .post('/intake/water', { delta_ml: deltaMl })
          .then((r) => {
            if (typeof r.data?.water_ml === 'number') setTodayWaterMl(r.data.water_ml);
          })
          .catch(() => {});
      }
      return nextVal;
    },
    [user]
  );

  const bumpIntakeVersion = useCallback(() => {
    setIntakeVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    initAppTelemetry();
  }, []);

  // Apply unified Tandav dark theme, dir, textSize, reducedMotion to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');

    root.classList.remove('text-scale-large', 'text-scale-xl');
    if (textSize === 'large') root.classList.add('text-scale-large');
    if (textSize === 'xl') root.classList.add('text-scale-xl');

    root.classList.toggle('reduce-motion', reducedMotion);

    const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
    root.setAttribute('lang', lang);
    root.setAttribute('dir', langMeta?.dir || 'ltr');
  }, [theme, textSize, reducedMotion, lang]);

  // Online / Offline listeners
  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem('aahar_token');
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
      const dbGoal = res.data?.nutrition_goal?.goal_type || res.data?.preferences?.weight_goal;
      if (dbGoal) {
        setGoalState(dbGoal);
        localStorage.setItem('aahar_goal', dbGoal);
      }
      api
        .get('/intake?days=1')
        .then((ir) => {
          if (typeof ir.data?.today_water_ml === 'number') {
            setTodayWaterMl(ir.data.today_water_ml);
          }
        })
        .catch(() => {});
    } catch {
      localStorage.removeItem('aahar_token');
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const loginSuccess = useCallback((token, userObj) => {
    localStorage.setItem('aahar_token', token);
    setUser(userObj);
    const dbGoal = userObj?.nutrition_goal?.goal_type || userObj?.preferences?.weight_goal;
    if (dbGoal) {
      setGoalState(dbGoal);
      localStorage.setItem('aahar_goal', dbGoal);
    }
  }, []);

  const logout = useCallback(() => {
    const sbTok = localStorage.getItem('aahar_supabase_token');
    supabaseSignOut(sbTok);
    localStorage.removeItem('aahar_token');
    localStorage.removeItem('aahar_supabase_token');
    setUser(null);
  }, []);

  const toggleCompareProduct = useCallback((product) => {
    setCompareBasket((prev) => {
      const exists = prev.some((p) => p.id === product.id && p.barcode === product.barcode);
      let next;
      if (exists) {
        next = prev.filter((p) => !(p.id === product.id && p.barcode === product.barcode));
      } else {
        if (prev.length >= 4) {
          next = [...prev.slice(1), product];
        } else {
          next = [...prev, product];
        }
      }
      localStorage.setItem('aahar_compare_basket', JSON.stringify(next));
      return next;
    });
  }, []);

  const t = useCallback(
    (key) => {
      const dict = translations[lang] || translations.en;
      return dict[key] || translations.en[key] || key;
    },
    [lang]
  );

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        setTheme,
        jurisdiction,
        setJurisdiction,
        textSize,
        setTextSize,
        reducedMotion,
        setReducedMotion,
        goal,
        setGoal,
        soundEnabled,
        setSoundEnabled,
        todayWaterMl,
        adjustWater,
        intakeVersion,
        bumpIntakeVersion,
        user,
        setUser,
        authLoading,
        refreshMe,
        loginSuccess,
        logout,
        isOnline,
        compareBasket,
        toggleCompareProduct,
        t,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
