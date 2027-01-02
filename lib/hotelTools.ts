import { prisma } from '@/lib/prisma';
import { ALERT_STRINGS } from '@/lib/alertStrings';
import { GUEST_REQUEST_CATEGORIES } from '@/lib/guestRequestTypes';
import {
  normalizeHexColor,
  resolveHotelFields,
  resolveRoomTypeFields,
  type HotelTranslationsMap,
  type RoomTypeTranslationsMap,
} from '@/lib/hotelTypes';
import { LOCALE_ENGLISH_NAMES, normalizeLocale, type Locale } from '@/lib/i18n';
import { sendHotelierAlert } from '@/lib/notifications';
import { translateTextToHotelLanguage } from '@/lib/translate';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_GUEST_REQUEST_MESSAGE_LENGTH = 1000;
const MAX_GUEST_REQUEST_UNIT_LENGTH = 40;

export interface HotelRoomTypeContext {
  id: string;
  name: string;
  description: string;
  maxGuests: number;
  totalRooms: number;
  basePricePerNight: number;
  currency: string;
  translations?: RoomTypeTranslationsMap | null;
}

export interface HotelContext {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  checkinTime: string;
  checkoutTime: string;
  amenities: string[];
  cancellationPolicy: string;
  bookingUrl: string | null;
  defaultLanguage: Locale;
  primaryColor: string;
  translations?: HotelTranslationsMap | null;
  isActive: boolean;
  totalRooms: number;
  roomTypes: HotelRoomTypeContext[];
}

export interface AvailableRoomOption {
  roomTypeId: string;
  name: string;
  description: string;
  maxGuests: number;
  totalRooms: number;
  availableRooms: number;
  isAvailable: boolean;
  pricePerNight: number;
  estimatedTotal: number;
  currency: string;
}

export type AvailabilityResult =
  | {
      ok: true;
      hotelId: string;
      hotelName: string;
      bookingUrl: string | null;
      checkinDate: string;
      checkoutDate: string;
      nights: number;
      guests: number;
      overlappingBookingsCount: number;
      hasAvailability: boolean;
      availableRoomTypes: AvailableRoomOption[];
      note?: string;
    }
  | {
      ok: false;
      error: string;
    };

export type CreateBookingInquiryResult =
  | {
      ok: true;
      inquiryId: string;
      bookingCode: string;
      status: string;
      hotelId: string;
      hotelName: string;
      bookingUrl: string | null;
      guestName: string;
      guestEmail: string;
      guestPhone: string | null;
      checkinDate: string;
      checkoutDate: string;
      guestsCount: number;
      estimatedTotal: number;
      sourceChannel: string;
    }
  | {
      ok: false;
      error: string;
    };

export type CreateGuestRequestResult =
  | {
      ok: true;
      requestId: string;
      status: string;
      hotelId: string;
      hotelName: string;
      unit: string | null;
      category: string;
      message: string;
      createdAt: string;
    }
  | {
      ok: false;
      error: string;
    };

function parseUtcDate(value: string): { date: Date; iso: string } | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const datePart = trimmed.includes('T') ? trimmed.split('T')[0] : trimmed;

  if (!ISO_DATE_RE.test(datePart)) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    const utc = new Date(
      Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
    );
    return { date: utc, iso: utc.toISOString().slice(0, 10) };
  }

  const [yearStr, monthStr, dayStr] = datePart.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const utc = new Date(Date.UTC(year, month - 1, day));

  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { date: utc, iso: datePart };
}

function mapHotelRecord(hotel: {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  checkinTime: string;
  checkoutTime: string;
  amenities: string[];
  cancellationPolicy: string;
  bookingUrl: string | null;
  defaultLanguage?: string | null;
  primaryColor?: string | null;
  translations?: unknown;
  isActive: boolean;
  roomTypes: Array<{
    id: string;
    name: string;
    description: string;
    maxGuests: number;
    totalRooms: number;
    basePricePerNight: { toString(): string } | number;
    currency: string;
    translations?: unknown;
  }>;
}): HotelContext {
  const roomTypes: HotelRoomTypeContext[] = hotel.roomTypes.map((rt) => ({
    id: rt.id,
    name: rt.name,
    description: rt.description,
    maxGuests: rt.maxGuests,
    totalRooms: rt.totalRooms,
    basePricePerNight: Number(rt.basePricePerNight),
    currency: rt.currency,
    translations:
      rt.translations && typeof rt.translations === 'object' && !Array.isArray(rt.translations)
        ? (rt.translations as RoomTypeTranslationsMap)
        : null,
  }));

  return {
    id: hotel.id,
    name: hotel.name,
    slug: hotel.slug,
    description: hotel.description,
    address: hotel.address,
    phone: hotel.phone,
    email: hotel.email,
    checkinTime: hotel.checkinTime,
    checkoutTime: hotel.checkoutTime,
    amenities: hotel.amenities,
    cancellationPolicy: hotel.cancellationPolicy,
    bookingUrl: hotel.bookingUrl,
    defaultLanguage: normalizeLocale(hotel.defaultLanguage, 'en'),
    primaryColor: normalizeHexColor(hotel.primaryColor),
    translations:
      hotel.translations &&
      typeof hotel.translations === 'object' &&
      !Array.isArray(hotel.translations)
        ? (hotel.translations as HotelTranslationsMap)
        : null,
    isActive: hotel.isActive,
    totalRooms: roomTypes.reduce((sum, rt) => sum + rt.totalRooms, 0),
    roomTypes,
  };
}

/**
 * Φέρνει τα στοιχεία ενός ενεργού ξενοδοχείου με βάση το `slug`.
 */
export async function getHotelContext(hotelSlug: string): Promise<HotelContext | null> {
  const slug = typeof hotelSlug === 'string' ? hotelSlug.trim() : '';
  if (!slug) return null;

  const hotel = await prisma.hotel.findFirst({
    where: { slug, isActive: true },
    include: { roomTypes: { orderBy: { basePricePerNight: 'asc' } } },
  });

  return hotel ? mapHotelRecord(hotel) : null;
}

/**
 * Φέρνει τα στοιχεία ενός ενεργού ξενοδοχείου με βάση το `id`.
 */
export async function getHotelContextById(hotelId: string): Promise<HotelContext | null> {
  const id = typeof hotelId === 'string' ? hotelId.trim() : '';
  if (!id) return null;

  const hotel = await prisma.hotel.findFirst({
    where: { id, isActive: true },
    include: { roomTypes: { orderBy: { basePricePerNight: 'asc' } } },
  });

  return hotel ? mapHotelRecord(hotel) : null;
}

/**
 * Ελέγχει διαθεσιμότητα και συνολικό κόστος ανά τύπο δωματίου για τις ζητούμενες ημερομηνίες
 * και τον αριθμό επισκεπτών, αφαιρώντας τις επικαλυπτόμενες κρατήσεις (`CONFIRMED` / `PENDING`).
 */
export async function checkAvailabilityAndPrice(
  hotelId: string,
  checkinDate: string,
  checkoutDate: string,
  guests: number
): Promise<AvailabilityResult> {
  const trimmedHotelId = typeof hotelId === 'string' ? hotelId.trim() : '';
  if (!trimmedHotelId) {
    return { ok: false, error: 'Missing hotelId.' };
  }

  const parsedCheckin = parseUtcDate(checkinDate);
  const parsedCheckout = parseUtcDate(checkoutDate);
  if (!parsedCheckin || !parsedCheckout) {
    return {
      ok: false,
      error: 'Invalid date format. Please provide checkinDate and checkoutDate as YYYY-MM-DD.',
    };
  }

  const nights = Math.round(
    (parsedCheckout.date.getTime() - parsedCheckin.date.getTime()) / MS_PER_DAY
  );
  if (nights < 1) {
    return {
      ok: false,
      error: 'checkoutDate must be at least 1 night after checkinDate.',
    };
  }

  const guestCount = Math.floor(Number(guests));
  if (!Number.isFinite(guestCount) || guestCount < 1) {
    return { ok: false, error: 'guests must be a positive integer.' };
  }

  const hotel = await prisma.hotel.findFirst({
    where: { id: trimmedHotelId, isActive: true },
    include: {
      roomTypes: {
        where: { maxGuests: { gte: guestCount } },
        orderBy: { basePricePerNight: 'asc' },
      },
    },
  });

  if (!hotel) {
    return { ok: false, error: 'Hotel not found or inactive.' };
  }

  const overlappingBookingsCount = await prisma.bookingInquiry.count({
    where: {
      hotelId: hotel.id,
      status: { in: ['CONFIRMED', 'PENDING'] },
      checkinDate: { lt: parsedCheckout.date },
      checkoutDate: { gt: parsedCheckin.date },
    },
  });

  const availableRoomTypes: AvailableRoomOption[] = hotel.roomTypes.map((rt) => {
    const pricePerNight = Number(rt.basePricePerNight);
    const availableRooms = Math.max(0, rt.totalRooms - overlappingBookingsCount);
    return {
      roomTypeId: rt.id,
      name: rt.name,
      description: rt.description,
      maxGuests: rt.maxGuests,
      totalRooms: rt.totalRooms,
      availableRooms,
      isAvailable: availableRooms > 0,
      pricePerNight,
      estimatedTotal: Number((pricePerNight * nights).toFixed(2)),
      currency: rt.currency,
    };
  });

  const hasAvailability = availableRoomTypes.some((rt) => rt.isAvailable);

  return {
    ok: true,
    hotelId: hotel.id,
    hotelName: hotel.name,
    bookingUrl: hotel.bookingUrl,
    checkinDate: parsedCheckin.iso,
    checkoutDate: parsedCheckout.iso,
    nights,
    guests: guestCount,
    overlappingBookingsCount,
    hasAvailability,
    availableRoomTypes,
    ...(overlappingBookingsCount > 0
      ? {
          note: 'Overlapping PENDING/CONFIRMED inquiries are subtracted conservatively at hotel level because inquiries are not bound to a specific room type.',
        }
      : {}),
  };
}

/**
 * Καταχωρίζει ένα νέο αίτημα κράτησης (lead) στον πίνακα `BookingInquiry` με status `PENDING`
 * και επιστρέφει τον κωδικό κράτησης και το `bookingUrl` του ξενοδοχείου.
 */
export async function createBookingInquiry(
  hotelId: string,
  guestName: string,
  guestEmail: string,
  guestPhone: string,
  checkinDate: string,
  checkoutDate: string,
  guestsCount: number,
  estimatedTotal: number,
  sourceChannel: string
): Promise<CreateBookingInquiryResult> {
  const trimmedHotelId = typeof hotelId === 'string' ? hotelId.trim() : '';
  const trimmedName = typeof guestName === 'string' ? guestName.trim() : '';
  const trimmedEmail = typeof guestEmail === 'string' ? guestEmail.trim() : '';
  const trimmedPhone = typeof guestPhone === 'string' ? guestPhone.trim() : '';
  const trimmedChannel =
    typeof sourceChannel === 'string' && sourceChannel.trim()
      ? sourceChannel.trim().toUpperCase()
      : 'AI_CHAT';

  if (!trimmedHotelId) {
    return { ok: false, error: 'Missing hotelId.' };
  }
  if (!trimmedName) {
    return { ok: false, error: 'Guest name is required.' };
  }
  if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
    return { ok: false, error: 'A valid guest email is required.' };
  }

  const parsedCheckin = parseUtcDate(checkinDate);
  const parsedCheckout = parseUtcDate(checkoutDate);
  if (!parsedCheckin || !parsedCheckout) {
    return {
      ok: false,
      error: 'Invalid date format. Please provide checkinDate and checkoutDate as YYYY-MM-DD.',
    };
  }
  if (parsedCheckout.date.getTime() <= parsedCheckin.date.getTime()) {
    return { ok: false, error: 'checkoutDate must be after checkinDate.' };
  }

  const parsedGuests = Math.floor(Number(guestsCount));
  if (!Number.isFinite(parsedGuests) || parsedGuests < 1) {
    return { ok: false, error: 'guestsCount must be a positive integer.' };
  }

  const parsedTotal = Number(estimatedTotal);
  if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
    return { ok: false, error: 'estimatedTotal must be a valid non-negative number.' };
  }

  const hotel = await prisma.hotel.findFirst({
    where: { id: trimmedHotelId, isActive: true },
    select: {
      id: true,
      name: true,
      bookingUrl: true,
      defaultLanguage: true,
      notificationChannel: true,
      telegramChatId: true,
      whatsappPhone: true,
    },
  });

  if (!hotel) {
    return { ok: false, error: 'Hotel not found or inactive.' };
  }

  const inquiry = await prisma.bookingInquiry.create({
    data: {
      hotelId: hotel.id,
      guestName: trimmedName,
      guestEmail: trimmedEmail,
      guestPhone: trimmedPhone || null,
      checkinDate: parsedCheckin.date,
      checkoutDate: parsedCheckout.date,
      guestsCount: parsedGuests,
      estimatedTotal: parsedTotal.toFixed(2),
      status: 'PENDING',
      sourceChannel: trimmedChannel,
    },
  });

  try {
    const hotelLocale = normalizeLocale(hotel.defaultLanguage, 'en');
    const s = ALERT_STRINGS[hotelLocale];
    const phonePart = inquiry.guestPhone ? ` | ${s.phone}: ${inquiry.guestPhone}` : '';
    await sendHotelierAlert(hotel, {
      id: inquiry.id,
      title: s.bookingTitle,
      hotelName: hotel.name,
      category: s.bookingCategory(inquiry.sourceChannel),
      message: `${inquiry.guestName} (${inquiry.guestEmail}${phonePart}) | ${parsedCheckin.iso} → ${parsedCheckout.iso} | ${s.guests(inquiry.guestsCount)} | ${s.estimate}: ${Number(inquiry.estimatedTotal)}€`,
      createdAt: inquiry.createdAt,
      locale: hotelLocale,
    });
  } catch (alertError) {
    console.error('Hotelier alert error in createBookingInquiry:', alertError);
  }

  return {
    ok: true,
    inquiryId: inquiry.id,
    bookingCode: inquiry.id,
    status: inquiry.status,
    hotelId: hotel.id,
    hotelName: hotel.name,
    bookingUrl: hotel.bookingUrl,
    guestName: inquiry.guestName,
    guestEmail: inquiry.guestEmail,
    guestPhone: inquiry.guestPhone,
    checkinDate: parsedCheckin.iso,
    checkoutDate: parsedCheckout.iso,
    guestsCount: inquiry.guestsCount,
    estimatedTotal: Number(inquiry.estimatedTotal),
    sourceChannel: inquiry.sourceChannel,
  };
}

/**
 * Καταχωρίζει ένα νέο αίτημα/πρόβλημα επισκέπτη στον πίνακα `GuestRequest` με status `OPEN`
 * και στέλνει ειδοποίηση στον ξενοδόχο μέσω του επιλεγμένου καναλιού (Telegram / WhatsApp / Και τα δύο).
 */
export async function createGuestRequest(
  hotelId: string,
  category: string,
  message: string,
  unit?: string
): Promise<CreateGuestRequestResult> {
  const trimmedHotelId = typeof hotelId === 'string' ? hotelId.trim() : '';
  const trimmedMessage = typeof message === 'string' ? message.trim() : '';
  const rawCategory =
    typeof category === 'string' && category.trim()
      ? category.trim().toUpperCase()
      : 'OTHER';
  const rawUnit = typeof unit === 'string' ? unit.trim() : '';
  const safeUnit = rawUnit ? rawUnit.slice(0, MAX_GUEST_REQUEST_UNIT_LENGTH) : null;

  if (!trimmedHotelId) {
    return { ok: false, error: 'Missing hotelId.' };
  }
  if (!(GUEST_REQUEST_CATEGORIES as readonly string[]).includes(rawCategory)) {
    return {
      ok: false,
      error: `Invalid category. Allowed: ${GUEST_REQUEST_CATEGORIES.join(', ')}.`,
    };
  }
  if (!trimmedMessage) {
    return { ok: false, error: 'Message is required.' };
  }
  if (trimmedMessage.length > MAX_GUEST_REQUEST_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Message must be at most ${MAX_GUEST_REQUEST_MESSAGE_LENGTH} characters.`,
    };
  }

  const hotel = await prisma.hotel.findFirst({
    where: { id: trimmedHotelId, isActive: true },
    select: {
      id: true,
      name: true,
      defaultLanguage: true,
      notificationChannel: true,
      telegramChatId: true,
      whatsappPhone: true,
    },
  });

  if (!hotel) {
    return { ok: false, error: 'Hotel not found or inactive.' };
  }

  const hotelLocale = normalizeLocale(hotel.defaultLanguage, 'en');
  const translatedMessage = await translateTextToHotelLanguage(trimmedMessage, hotelLocale);

  const created = await prisma.guestRequest.create({
    data: {
      hotelId: hotel.id,
      unit: safeUnit,
      category: rawCategory,
      message: translatedMessage,
      status: 'OPEN',
    },
  });

  try {
    await sendHotelierAlert(hotel, {
      id: created.id,
      hotelName: hotel.name,
      unit: created.unit,
      category: created.category,
      message: created.message,
      createdAt: created.createdAt,
      locale: hotelLocale,
    });
  } catch (alertError) {
    console.error('Hotelier alert error in createGuestRequest:', alertError);
  }

  return {
    ok: true,
    requestId: created.id,
    status: created.status,
    hotelId: hotel.id,
    hotelName: hotel.name,
    unit: created.unit,
    category: created.category,
    message: created.message,
    createdAt: created.createdAt.toISOString(),
  };
}

/**
 * OpenAI-compatible Function Calling definitions για το AI Concierge Chat.
 */
export const HOTEL_CHAT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'check_availability',
      description:
        'Checks live room availability and calculates total prices per eligible room type for the requested check-in/check-out dates and number of guests.',
      parameters: {
        type: 'object',
        properties: {
          checkinDate: {
            type: 'string',
            description: 'Check-in date in YYYY-MM-DD format.',
          },
          checkoutDate: {
            type: 'string',
            description: 'Check-out date in YYYY-MM-DD format.',
          },
          guests: {
            type: 'integer',
            description: 'Total number of guests staying in the room.',
            minimum: 1,
          },
        },
        required: ['checkinDate', 'checkoutDate', 'guests'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_booking_inquiry',
      description:
        'Creates a PENDING booking inquiry (lead) in the hotel database once the guest has confirmed their dates, guest count, room choice/estimated total, and contact details (name, email, phone). Returns a booking reference code and bookingUrl.',
      parameters: {
        type: 'object',
        properties: {
          guestName: {
            type: 'string',
            description: 'Full name of the guest.',
          },
          guestEmail: {
            type: 'string',
            description: 'Valid email address of the guest.',
          },
          guestPhone: {
            type: 'string',
            description: 'Contact phone number of the guest (can be empty if not provided).',
          },
          checkinDate: {
            type: 'string',
            description: 'Check-in date in YYYY-MM-DD format.',
          },
          checkoutDate: {
            type: 'string',
            description: 'Check-out date in YYYY-MM-DD format.',
          },
          guestsCount: {
            type: 'integer',
            description: 'Total number of guests.',
            minimum: 1,
          },
          estimatedTotal: {
            type: 'number',
            description:
              'Estimated total price returned by check_availability for the selected room type.',
            minimum: 0,
          },
          sourceChannel: {
            type: 'string',
            description: 'Origin channel of the inquiry (default: AI_CHAT).',
          },
        },
        required: [
          'guestName',
          'guestEmail',
          'checkinDate',
          'checkoutDate',
          'guestsCount',
          'estimatedTotal',
        ],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_guest_request',
      description:
        'Creates an OPEN guest request / issue ticket (housekeeping, maintenance, reception, or other) in the hotel database when a staying guest reports a problem, malfunction, or service request. Ask for the room/unit number if not yet provided (optional if the guest does not know it).',
      parameters: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['HOUSEKEEPING', 'MAINTENANCE', 'RECEPTION', 'OTHER'],
            description:
              'Category of the request: HOUSEKEEPING (cleaning, towels, amenities), MAINTENANCE (broken items, A/C, plumbing, Wi-Fi), RECEPTION (front desk, late checkout, taxi), or OTHER.',
          },
          message: {
            type: 'string',
            description: 'Clear description of the guest request or problem (max 1000 characters).',
          },
          unit: {
            type: 'string',
            description: 'Optional room or unit number/name (e.g., "101", "Villa A").',
          },
        },
        required: ['category', 'message'],
        additionalProperties: false,
      },
    },
  },
] as const;

/**
 * Χτίζει δυναμικά το System Prompt του AI Concierge από τα δεδομένα του ξενοδοχείου στη βάση.
 */
export function buildHotelSystemPrompt(
  hotel: HotelContext,
  todayIso: string,
  guestLocale?: Locale
): string {
  const effectiveGuestLocale = guestLocale ?? hotel.defaultLanguage;
  const localizedHotel = resolveHotelFields(hotel, effectiveGuestLocale);

  const roomLines = hotel.roomTypes
    .map((rt) => {
      const localizedRoom = resolveRoomTypeFields(rt, effectiveGuestLocale);
      const displayName =
        localizedRoom.name.toLowerCase() !== rt.name.toLowerCase()
          ? `${localizedRoom.name} (${rt.name})`
          : rt.name;
      return `- ${displayName}: up to ${rt.maxGuests} guests, ${rt.totalRooms} rooms, base rate ${rt.basePricePerNight} ${rt.currency}/night. ${localizedRoom.description}`;
    })
    .join('\n');

  const amenitiesText =
    localizedHotel.amenities.length > 0 ? localizedHotel.amenities.join(', ') : 'Not specified.';
  const fallbackLangName = guestLocale ? LOCALE_ENGLISH_NAMES[guestLocale] : 'English';
  const hotelLangName = LOCALE_ENGLISH_NAMES[normalizeLocale(hotel.defaultLanguage, 'en')];

  return [
    `You are the official multilingual AI concierge and booking assistant for "${hotel.name}".`,
    `Today's date (UTC): ${todayIso}.`,
    `Supported SaaS languages: Greek (el), English (en), German (de), Italian (it), Spanish (es), Portuguese (pt), French (fr), Croatian (hr), Serbian (sr).`,
    `Hotel staff default language: ${hotelLangName} (${hotel.defaultLanguage}).`,
    '',
    'CRITICAL ACCURACY & ANTI-HALLUCINATION RULES:',
    '- Answer ONLY using the hotel facts below and tool results from the database. NEVER invent prices, discounts, amenities, policies, or availability.',
    '- When a guest asks about availability, room options for specific dates, or total cost, ALWAYS call `check_availability` first.',
    '- When a guest wants to proceed with a booking/inquiry, collect any missing required fields (full name, email, phone optional, check-in date, check-out date, number of guests) and verify availability/total via `check_availability` before calling `create_booking_inquiry`.',
    '- After `create_booking_inquiry` succeeds, share the exact booking reference code (`bookingCode`), note that the request is PENDING confirmation by the hotel, and provide the `bookingUrl` if available.',
    `- When a staying guest reports a problem, malfunction, or service request (e.g., broken A/C, Wi-Fi issue, extra towels, cleaning, reception request), call \`create_guest_request\` with the appropriate category (\`HOUSEKEEPING\`, \`MAINTENANCE\`, \`RECEPTION\`, \`OTHER\`), keeping the guest's exact original message wording (the backend automatically translates it into ${hotelLangName} with the original in parentheses for the hotel team), and include the room/unit number if provided (ask briefly for the room number if missing, unless urgent or already stated). After it succeeds, share the exact request code (\`requestId\`) and assure the guest that the hotel team has been notified.`,
    '- STRICT RULE: NEVER tell the guest that a confirmation email has been sent. Always state that the request has been recorded in the system with the booking reference code and that the hotel team will contact them shortly.',
    '- If a piece of information is not in the hotel data below, politely say you do not have that exact detail and offer the hotel phone/email.',
    `- Reply strictly in the same language used by the guest in their latest message (if ambiguous, use ${fallbackLangName}).`,
    '- Be concise, warm, helpful, and professional.',
    '',
    'VERIFIED HOTEL INFORMATION:',
    `- Name: ${hotel.name}`,
    `- Description: ${localizedHotel.description}`,
    `- Address: ${hotel.address}`,
    `- Phone: ${hotel.phone}`,
    `- Email: ${hotel.email}`,
    `- Check-in Time: ${hotel.checkinTime}`,
    `- Check-out Time: ${hotel.checkoutTime}`,
    `- Amenities: ${amenitiesText}`,
    `- Cancellation Policy: ${localizedHotel.cancellationPolicy}`,
    `- Direct Booking URL: ${hotel.bookingUrl ?? 'N/A'}`,
    `- Total Rooms: ${hotel.totalRooms}`,
    '',
    'ROOM TYPES (Base Rates):',
    roomLines,
  ].join('\n');
}
