'use client';

import { Character } from '../src/types/character';
import { CharacterAvatar } from '../src/components/CharacterAvatar';
import { getContrastTextColor } from '@/lib/hotelTypes';
import { Locale } from '@/lib/i18n';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface MessageBubbleProps {
  message: Message;
  language: Locale;
  character?: Pick<Character, 'name' | 'avatar' | 'accentColor'> | null;
  accentColor?: string;
}

function renderFormattedContent(content: string, isUser: boolean, textColor?: string) {
  const segments = content.split(/(\*[^*\n]+\*)/g);
  return segments.map((segment, index) => {
    if (segment.startsWith('*') && segment.endsWith('*') && segment.length > 2) {
      return (
        <em
          key={index}
          className={`italic ${isUser && !textColor ? 'text-white/85' : isUser ? 'opacity-85' : 'text-text-muted'}`}
        >
          {segment.slice(1, -1)}
        </em>
      );
    }
    return <span key={index}>{segment}</span>;
  });
}

export default function MessageBubble({
  message,
  language: _language,
  character,
  accentColor,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const userTextColor = isUser && accentColor ? getContrastTextColor(accentColor) : undefined;

  return (
    <div
      className={`flex items-start gap-2.5 w-full min-w-0 ${
        isUser ? 'justify-end' : 'justify-start'
      }`}
    >
      {!isUser && character && (
        <CharacterAvatar character={character} size="sm" />
      )}
      <div
        className={`max-w-[80%] min-w-0 overflow-hidden rounded-2xl px-4 py-3 ${
          isUser
            ? accentColor
              ? ''
              : 'bg-accent text-white'
            : 'bg-dark-card border border-dark-border text-text-primary'
        }`}
        style={
          isUser && accentColor
            ? { backgroundColor: accentColor, color: userTextColor }
            : undefined
        }
      >
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          {renderFormattedContent(message.content, isUser, userTextColor)}
        </p>
      </div>
    </div>
  );
}