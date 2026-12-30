'use client';

import React, { useEffect, useState } from 'react';
import { Character } from '../types/character';

interface CharacterAvatarProps {
  character: Pick<Character, 'name' | 'avatar' | 'accentColor'> &
    Partial<Pick<Character, 'id'>>;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<CharacterAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-sm rounded-full',
  md: 'w-14 h-14 text-lg rounded-2xl',
  lg: 'w-full aspect-[4/3] text-3xl rounded-xl',
};

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  character,
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  const resolvedSrc =
    character.avatar || (character.id ? `/avatars/${character.id}.webp` : undefined);

  useEffect(() => {
    setImgError(false);
  }, [character.id, character.name, resolvedSrc]);

  const initial = character.name.trim().charAt(0).toUpperCase() || '?';
  const showImage = Boolean(resolvedSrc) && !imgError;

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center font-semibold text-white shrink-0 select-none ${SIZE_CLASSES[size]}`}
      style={{
        background: `linear-gradient(135deg, ${character.accentColor}cc, #18181b)`,
        border: `1px solid ${character.accentColor}55`,
      }}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={character.name}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};