import React, { useState, useRef, useEffect } from 'react';
import { Locale, SUPPORTED_LOCALES, LOCALE_FLAGS, LOCALE_NAMES } from '@/lib/i18n';

interface LanguageDropdownProps {
  language: Locale;
  onSelectLanguage: (locale: Locale) => void;
}

export default function LanguageDropdown({
  language,
  onSelectLanguage,
}: LanguageDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-dark-bg border border-dark-border text-text-primary hover:border-accent transition-colors shadow-sm focus:outline-none"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <span className="text-base leading-none">{LOCALE_FLAGS[language]}</span>
        <span className="text-text-muted text-[10px]">▼</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-24 rounded-xl bg-dark-card border border-dark-border shadow-xl z-50 overflow-hidden py-1">
          {SUPPORTED_LOCALES.map((loc) => {
            const isSelected = language === loc;
            return (
              <button
                key={loc}
                type="button"
                onClick={() => {
                  onSelectLanguage(loc);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-center px-3 py-2 text-base transition-colors ${
                  isSelected
                    ? 'bg-accent/15 text-accent font-semibold'
                    : 'text-text-muted hover:bg-dark-border/40 hover:text-text-primary'
                }`}
              >
                <span className="leading-none">{LOCALE_NAMES[loc]}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

