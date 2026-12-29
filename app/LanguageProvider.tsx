"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Language = "bn" | "en";

type LanguageContextType = {
  lang: Language;
  setLang: (language: Language) => void;
  t: (bn: string, en: string) => string;
};

const LanguageContext =
  createContext<LanguageContextType | null>(null);

export function LanguageProvider({
  children,
  initialLanguage = "bn",
}: {
  children: ReactNode;
  initialLanguage?: Language;
}) {
  const [lang, setLanguage] =
    useState<Language>(initialLanguage);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(
        "newsbloom-language"
      );

      if (saved === "bn" || saved === "en") {
        setLanguage(saved);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const path = window.location.pathname;
    document.documentElement.lang =
      path.startsWith("/en/news/") ? "en" :
      path.startsWith("/news/") ? "bn" : lang;
  }, [lang]);

  useEffect(() => {
    const path = window.location.pathname;

    if (path.startsWith("/en/news/")) {
      setLanguage("en");
      try {
        localStorage.setItem("newsbloom-language", "en");
      } catch {}
    }
  }, []);

  function setLang(language: Language) {
    setLanguage(language);

    try {
      localStorage.setItem(
        "newsbloom-language",
        language
      );
    } catch {}
  }

  const t = (bn: string, en: string) =>
    lang === "bn" ? bn : en;

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, t }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error(
      "useLanguage requires LanguageProvider"
    );
  }

  return context;
}
