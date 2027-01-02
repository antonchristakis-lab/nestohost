'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { Locale } from '../../lib/i18n';
import { Character } from '../types/character';
import { CharacterAvatar } from './CharacterAvatar';

interface CharacterGridProps {
  characters: Character[];
  onSelectCharacter: (character: Character) => void;
  language?: Locale;
  blockedIds?: string[];
}

const labels: Record<
  Locale,
  {
    heading: string;
    subtitle: string;
    searchPlaceholder: string;
    allCategories: string;
    empty: string;
    startChat: string;
  }
> = {
  el: {
    heading: 'Επίλεξε χαρακτήρα',
    subtitle: 'Διάλεξε μια ιστορία για να ξεκινήσεις τη συνομιλία.',
    searchPlaceholder: 'Αναζήτηση ονόματος, ρόλου ή κατηγορίας...',
    allCategories: 'Όλοι',
    empty: 'Δεν βρέθηκαν χαρακτήρες με αυτά τα κριτήρια.',
    startChat: 'Έναρξη συνομιλίας →',
  },
  en: {
    heading: 'Choose a character',
    subtitle: 'Pick a persona to start your conversation.',
    searchPlaceholder: 'Search by name, role, or category...',
    allCategories: 'All',
    empty: 'No characters matched your search.',
    startChat: 'Start chat →',
  },
  it: {
    heading: 'Scegli un personaggio',
    subtitle: 'Seleziona una persona per iniziare la conversazione.',
    searchPlaceholder: 'Cerca per nome, ruolo o categoria...',
    allCategories: 'Tutti',
    empty: 'Nessun personaggio corrisponde alla ricerca.',
    startChat: 'Avvia chat →',
  },
  es: {
    heading: 'Elige un personaje',
    subtitle: 'Selecciona un perfil para iniciar tu conversación.',
    searchPlaceholder: 'Buscar por nombre, rol o categoría...',
    allCategories: 'Todos',
    empty: 'Ningún personaje coincide con tu búsqueda.',
    startChat: 'Iniciar chat →',
  },
  pt: {
    heading: 'Escolha uma personagem',
    subtitle: 'Selecione um perfil para iniciar a conversa.',
    searchPlaceholder: 'Pesquisar por nome, papel ou categoria...',
    allCategories: 'Todos',
    empty: 'Nenhuma personagem corresponde à pesquisa.',
    startChat: 'Iniciar chat →',
  },
  fr: {
    heading: 'Choisissez un personnage',
    subtitle: 'Sélectionnez un profil pour commencer la conversation.',
    searchPlaceholder: 'Rechercher par nom, rôle ou catégorie...',
    allCategories: 'Tous',
    empty: 'Aucun personnage ne correspond à votre recherche.',
    startChat: 'Démarrer le chat →',
  },
  hr: {
    heading: 'Odaberite lika',
    subtitle: 'Odaberite profil za početak razgovora.',
    searchPlaceholder: 'Pretraga po imenu, ulozi ili kategoriji...',
    allCategories: 'Svi',
    empty: 'Nijedan lik ne odgovara pretrazi.',
    startChat: 'Pokreni razgovor →',
  },
  sr: {
    heading: 'Izaberite lika',
    subtitle: 'Izaberite profil za početak razgovora.',
    searchPlaceholder: 'Pretraga po imenu, ulozi ili kategoriji...',
    allCategories: 'Svi',
    empty: 'Nijedan lik ne odgovara pretrazi.',
    startChat: 'Pokreni razgovor →',
  },
  de: {
    heading: 'Wähle einen Charakter',
    subtitle: 'Wähle eine Geschichte aus, um das Gespräch zu beginnen.',
    searchPlaceholder: 'Nach Name, Rolle oder Kategorie suchen...',
    allCategories: 'Alle',
    empty: 'Keine Charaktere gefunden, die deiner Suche entsprechen.',
    startChat: 'Chat starten →',
  },
};

export const CharacterGrid: React.FC<CharacterGridProps> = ({
  characters,
  onSelectCharacter,
  language = 'el',
  blockedIds = [],
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const t = labels[language];

  useEffect(() => {
    setSelectedCategory('ALL');
  }, [language]);

  const visibleCharacters = useMemo(() => {
    if (!blockedIds.length) return characters;
    const blockedSet = new Set(blockedIds);
    return characters.filter((c) => !blockedSet.has(c.id));
  }, [characters, blockedIds]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(visibleCharacters.map((c) => c.category).filter(Boolean))
    );
    return unique;
  }, [visibleCharacters]);

  const filteredCharacters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleCharacters.filter((char) => {
      const matchesCategory =
        selectedCategory === 'ALL' || char.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        char.name.toLowerCase().includes(q) ||
        char.role.toLowerCase().includes(q) ||
        char.tagline.toLowerCase().includes(q) ||
        char.category.toLowerCase().includes(q)
      );
    });
  }, [visibleCharacters, searchQuery, selectedCategory]);

  return (
    <div className="w-full max-w-4xl mx-auto py-4 space-y-5 min-w-0 overflow-x-hidden">
      <div className="text-center space-y-1 px-1">
        <h2 className="text-xl font-bold text-text-primary break-words">{t.heading}</h2>
        <p className="text-xs text-text-muted break-words">{t.subtitle}</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between min-w-0">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="w-full sm:flex-1 min-w-0 bg-dark-card border border-dark-border rounded-xl px-3.5 py-2 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
        />

        <div className="flex flex-wrap gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              selectedCategory === 'ALL'
                ? 'border-accent bg-accent/20 text-accent font-medium'
                : 'border-dark-border bg-dark-card text-text-muted hover:text-text-primary'
            }`}
          >
            {t.allCategories}
          </button>
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                selectedCategory === category
                  ? 'border-accent bg-accent/20 text-accent font-medium'
                  : 'border-dark-border bg-dark-card text-text-muted hover:text-text-primary'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {filteredCharacters.length === 0 ? (
        <p className="text-sm text-text-muted text-center py-8 px-4 bg-dark-card border border-dark-border rounded-xl break-words">
          {t.empty}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
          {filteredCharacters.map((character) => (
            <button
              key={character.id}
              type="button"
              onClick={() => onSelectCharacter(character)}
              className="w-full min-w-0 overflow-hidden text-left bg-dark-card border border-dark-border hover:border-accent rounded-2xl p-4 flex flex-col gap-3 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CharacterAvatar character={character} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <h3 className="text-base font-semibold text-text-primary truncate min-w-0">
                      {character.name}
                    </h3>
                    <span
                      className="text-[11px] px-2 py-0.5 rounded-full shrink-0 border"
                      style={{
                        color: character.accentColor,
                        borderColor: `${character.accentColor}55`,
                        backgroundColor: `${character.accentColor}15`,
                      }}
                    >
                      {character.category}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted truncate">{character.role}</p>
                </div>
              </div>

              <p className="text-xs text-text-muted leading-relaxed line-clamp-3 break-words flex-1">
                {character.tagline}
              </p>

              <span className="text-xs font-medium text-accent">
                {t.startChat}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default CharacterGrid;

