import type { Locale } from '@/lib/i18n';

export const GUEST_REQUEST_CATEGORIES = [
  'HOUSEKEEPING',
  'MAINTENANCE',
  'RECEPTION',
  'OTHER',
] as const;

export type GuestRequestCategory = (typeof GUEST_REQUEST_CATEGORIES)[number];

export const GUEST_REQUEST_STATUSES = ['OPEN', 'IN_PROGRESS', 'DONE'] as const;

export type GuestRequestStatus = (typeof GUEST_REQUEST_STATUSES)[number];

export interface GuestRequestDTO {
  id: string;
  hotelId: string;
  hotelName: string;
  hotelSlug: string;
  unit: string | null;
  category: string;
  message: string;
  status: string;
  createdAt: string;
}

export const GUEST_REQUEST_CATEGORY_LABELS_BY_LOCALE: Record<
  Locale,
  Record<GuestRequestCategory, string>
> = {
  el: {
    HOUSEKEEPING: 'Καθαριότητα',
    MAINTENANCE: 'Συντήρηση',
    RECEPTION: 'Ρεσεψιόν',
    OTHER: 'Άλλο',
  },
  en: {
    HOUSEKEEPING: 'Housekeeping',
    MAINTENANCE: 'Maintenance',
    RECEPTION: 'Reception',
    OTHER: 'Other',
  },
  de: {
    HOUSEKEEPING: 'Reinigung',
    MAINTENANCE: 'Wartung',
    RECEPTION: 'Rezeption',
    OTHER: 'Sonstiges',
  },
  it: {
    HOUSEKEEPING: 'Pulizie',
    MAINTENANCE: 'Manutenzione',
    RECEPTION: 'Reception',
    OTHER: 'Altro',
  },
  es: {
    HOUSEKEEPING: 'Limpieza',
    MAINTENANCE: 'Mantenimiento',
    RECEPTION: 'Recepción',
    OTHER: 'Otro',
  },
  pt: {
    HOUSEKEEPING: 'Limpeza',
    MAINTENANCE: 'Manutenção',
    RECEPTION: 'Receção',
    OTHER: 'Outro',
  },
  fr: {
    HOUSEKEEPING: 'Ménage',
    MAINTENANCE: 'Maintenance',
    RECEPTION: 'Réception',
    OTHER: 'Autre',
  },
  hr: {
    HOUSEKEEPING: 'Čišćenje',
    MAINTENANCE: 'Održavanje',
    RECEPTION: 'Recepcija',
    OTHER: 'Ostalo',
  },
  sr: {
    HOUSEKEEPING: 'Čišćenje',
    MAINTENANCE: 'Održavanje',
    RECEPTION: 'Recepcija',
    OTHER: 'Ostalo',
  },
};

export const GUEST_REQUEST_STATUS_LABELS_BY_LOCALE: Record<
  Locale,
  Record<GuestRequestStatus, string>
> = {
  el: {
    OPEN: 'Ανοιχτό',
    IN_PROGRESS: 'Σε εξέλιξη',
    DONE: 'Ολοκληρωμένο',
  },
  en: {
    OPEN: 'Open',
    IN_PROGRESS: 'In progress',
    DONE: 'Done',
  },
  de: {
    OPEN: 'Offen',
    IN_PROGRESS: 'In Bearbeitung',
    DONE: 'Erledigt',
  },
  it: {
    OPEN: 'Aperto',
    IN_PROGRESS: 'In corso',
    DONE: 'Completato',
  },
  es: {
    OPEN: 'Abierto',
    IN_PROGRESS: 'En curso',
    DONE: 'Completado',
  },
  pt: {
    OPEN: 'Aberto',
    IN_PROGRESS: 'Em curso',
    DONE: 'Concluído',
  },
  fr: {
    OPEN: 'Ouvert',
    IN_PROGRESS: 'En cours',
    DONE: 'Terminé',
  },
  hr: {
    OPEN: 'Otvoreno',
    IN_PROGRESS: 'U tijeku',
    DONE: 'Završeno',
  },
  sr: {
    OPEN: 'Otvoreno',
    IN_PROGRESS: 'U toku',
    DONE: 'Završeno',
  },
};

export const GUEST_REQUEST_CATEGORY_LABELS: Record<GuestRequestCategory, string> =
  GUEST_REQUEST_CATEGORY_LABELS_BY_LOCALE.el;

export const GUEST_REQUEST_STATUS_LABELS: Record<GuestRequestStatus, string> =
  GUEST_REQUEST_STATUS_LABELS_BY_LOCALE.el;

export function getGuestRequestCategoryLabel(
  category: string | null | undefined,
  locale: Locale = 'en'
): string | null {
  if (!category || !category.trim()) return null;
  const upper = category.trim().toUpperCase();
  const labels = GUEST_REQUEST_CATEGORY_LABELS_BY_LOCALE[locale];
  return labels[upper as GuestRequestCategory] ?? category.trim();
}

export function getGuestRequestStatusLabel(
  status: string,
  locale: Locale = 'en'
): string {
  const upper = status.trim().toUpperCase();
  const labels = GUEST_REQUEST_STATUS_LABELS_BY_LOCALE[locale];
  return labels[upper as GuestRequestStatus] ?? status;
}

