import React, { useState, useRef, useEffect } from 'react';
import {
  Locale,
  SUPPORTED_LOCALES,
  LOCALE_FLAGS,
  LOCALE_LABELS,
  LOCALE_NAMES,
} from '@/lib/i18n';

interface LanguageDropdownProps {
  language: Locale;
  onSelectLanguage: (locale: Locale) => void;
  compact?: boolean;
}

export default function LanguageDropdown({
  language,
  onSelectLanguage,
  compact = false,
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
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-dark-bg border border-dark-border text-text-primary hover:border-accent transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={LOCALE_NAMES[language]}
      >
        <span className="text-base leading-none">{LOCALE_FLAGS[language]}</span>
        {!compact && (
          <span className="text-[11px] font-semibold tracking-wide text-text-primary hidden sm:inline">
            {LOCALE_LABELS[language]}
          </span>
        )}
        <span className="text-text-muted text-[10px]">▼</span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute right-0 mt-1.5 w-44 max-h-[70vh] overflow-y-auto rounded-xl bg-dark-card border border-dark-border shadow-2xl z-50 py-1"
        >
          {SUPPORTED_LOCALES.map((loc) => {
            const isSelected = language === loc;
            return (
              <button
                key={loc}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectLanguage(loc);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                  isSelected
                    ? 'bg-accent/15 text-accent font-semibold'
                    : 'text-text-muted hover:bg-dark-border/40 hover:text-text-primary'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="text-base leading-none">{LOCALE_FLAGS[loc]}</span>
                  <span className="truncate">{LOCALE_NAMES[loc]}</span>
                </span>
                <span className="text-[10px] font-mono opacity-70 shrink-0">
                  {LOCALE_LABELS[loc]}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

