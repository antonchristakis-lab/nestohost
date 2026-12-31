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

export const GUEST_REQUEST_CATEGORY_LABELS: Record<GuestRequestCategory, string> = {
  HOUSEKEEPING: 'Καθαριότητα',
  MAINTENANCE: 'Συντήρηση',
  RECEPTION: 'Ρεσεψιόν',
  OTHER: 'Άλλο',
};

export const GUEST_REQUEST_STATUS_LABELS: Record<GuestRequestStatus, string> = {
  OPEN: 'Ανοιχτό',
  IN_PROGRESS: 'Σε εξέλιξη',
  DONE: 'Ολοκληρωμένο',
};
