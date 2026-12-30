import type { Locale } from '@/lib/i18n';
import type { HotelDTO } from '@/lib/hotelTypes';

export interface HotelUiStrings {
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  adminLink: string;
  loading: string;
  errorTitle: string;
  retry: string;
  empty: string;
  roomsTotal: (n: number) => string;
  fromPrice: (price: number, currency: string) => string;
  checkInOut: string;
  roomTypesLabel: string;
  upToGuests: (n: number) => string;
  startChat: string;
  backToHotels: string;
  newChat: string;
  placeholder: string;
  send: string;
  typing: string;
  welcome: (hotel: HotelDTO) => string;
  quotaLabel: (remaining: number, limit: number) => string;
  toolAvailability: string;
  toolBooking: string;
  quickPrompts: string[];
  clearConfirm: string;
  errorGeneric: string;
  connecting: string;
}

export const HOTEL_UI_STRINGS: Record<Locale, HotelUiStrings> = {
  el: {
    badge: 'NESTOHOST • HOTEL AI DEMO',
    heroTitle: 'Επιλέξτε ξενοδοχείο για ζωντανή δοκιμή AI Concierge',
    heroSubtitle:
      'Κάθε βοηθός συνδέεται σε πραγματικό χρόνο με την PostgreSQL: ελέγχει διαθεσιμότητα, υπολογίζει τιμές και καταχωρεί αιτήματα κράτησης.',
    adminLink: 'Admin • Κρατήσεις',
    loading: 'Φόρτωση ξενοδοχείων από τη βάση δεδομένων...',
    errorTitle: 'Αποτυχία φόρτωσης ξενοδοχείων',
    retry: 'Επανάληψη',
    empty: 'Δεν υπάρχουν ενεργά ξενοδοχεία στη βάση δεδομένων.',
    roomsTotal: (n) => `${n} δωμάτια`,
    fromPrice: (p, c) => `Από ${p} ${c}/βράδυ`,
    checkInOut: 'Check-in / Check-out',
    roomTypesLabel: 'Τύποι δωματίων',
    upToGuests: (n) => `έως ${n} άτομα`,
    startChat: 'Έναρξη AI Συνομιλίας →',
    backToHotels: '← Ξενοδοχεία',
    newChat: 'Νέα συζήτηση',
    placeholder: 'Ρωτήστε για διαθεσιμότητα, τιμές, παροχές ή κράτηση...',
    send: 'Αποστολή',
    typing: 'Ο βοηθός ελέγχει...',
    welcome: (h) =>
      `Καλώς ήρθατε στο ${h.name}! Είμαι ο ψηφιακός βοηθός κρατήσεων. Μπορώ να ελέγξω live διαθεσιμότητα και τιμές, να σας ενημερώσω για check-in (${h.checkinTime}), check-out (${h.checkoutTime}), παροχές και πολιτική ακύρωσης, ή να καταχωρήσω αίτημα κράτησης. Πώς μπορώ να σας εξυπηρετήσω;`,
    quotaLabel: (r, l) => (l >= 999999 ? 'Απεριόριστα' : `${r}/${l} μηνύματα`),
    toolAvailability: 'Live έλεγχος διαθεσιμότητας',
    toolBooking: 'Αίτημα κράτησης καταχωρήθηκε',
    quickPrompts: [
      'Τι παροχές έχετε;',
      'Ποια είναι η πολιτική ακύρωσης;',
      'Έχετε διαθεσιμότητα για 2 άτομα 15–18 Ιουλίου;',
      'Τι ώρες είναι check-in και check-out;',
    ],
    clearConfirm: 'Θέλετε να ξεκινήσετε νέα συνομιλία και να καθαριστεί το ιστορικό;',
    errorGeneric: 'Παρουσιάστηκε σφάλμα επικοινωνίας. Δοκιμάστε ξανά.',
    connecting: 'Σύνδεση με το AI Concierge...',
  },
  en: {
    badge: 'NESTOHOST • HOTEL AI DEMO',
    heroTitle: 'Choose a hotel to test the live AI Concierge',
    heroSubtitle:
      'Each assistant connects directly to live PostgreSQL hotel data to check availability, calculate prices, and create booking inquiries.',
    adminLink: 'Admin • Bookings',
    loading: 'Loading hotels from the database...',
    errorTitle: 'Failed to load hotels',
    retry: 'Retry',
    empty: 'No active hotels found in the database.',
    roomsTotal: (n) => `${n} rooms`,
    fromPrice: (p, c) => `From ${p} ${c}/night`,
    checkInOut: 'Check-in / Check-out',
    roomTypesLabel: 'Room types',
    upToGuests: (n) => `up to ${n} guests`,
    startChat: 'Start AI Chat →',
    backToHotels: '← Hotels',
    newChat: 'New chat',
    placeholder: 'Ask about availability, prices, amenities, or booking...',
    send: 'Send',
    typing: 'Assistant is checking...',
    welcome: (h) =>
      `Welcome to ${h.name}! I'm your AI booking concierge. I can check live availability and total prices, answer questions about check-in (${h.checkinTime}), check-out (${h.checkoutTime}), amenities, and cancellation policy, or submit a booking inquiry. How can I help?`,
    quotaLabel: (r, l) => (l >= 999999 ? 'Unlimited' : `${r}/${l} messages`),
    toolAvailability: 'Live availability checked',
    toolBooking: 'Booking inquiry created',
    quickPrompts: [
      'What amenities do you offer?',
      'What is your cancellation policy?',
      'Do you have availability for 2 guests on July 15–18?',
      'What are check-in and check-out times?',
    ],
    clearConfirm: 'Start a new conversation and clear history?',
    errorGeneric: 'Communication error. Please try again.',
    connecting: 'Connecting to AI Concierge...',
  },
  sv: {
    badge: 'NESTOHOST • HOTEL AI DEMO',
    heroTitle: 'Välj ett hotell för att testa vår live AI Concierge',
    heroSubtitle:
      'Varje assistent är kopplad direkt till live-data i PostgreSQL för att kontrollera tillgänglighet, räkna ut priser och skapa bokningsförfrågningar.',
    adminLink: 'Admin • Bokningar',
    loading: 'Laddar hotell från databasen...',
    errorTitle: 'Kunde inte ladda hotell',
    retry: 'Försök igen',
    empty: 'Inga aktiva hotell hittades i databasen.',
    roomsTotal: (n) => `${n} rum`,
    fromPrice: (p, c) => `Från ${p} ${c}/natt`,
    checkInOut: 'Check-in / Check-out',
    roomTypesLabel: 'Rumstyper',
    upToGuests: (n) => `upp till ${n} gäster`,
    startChat: 'Starta AI-chatt →',
    backToHotels: '← Hotell',
    newChat: 'Ny chatt',
    placeholder: 'Fråga om tillgänglighet, priser, bekvämligheter eller bokning...',
    send: 'Skicka',
    typing: 'Assistenten kontrollerar...',
    welcome: (h) =>
      `Välkommen till ${h.name}! Jag är din digitala bokningsassistent. Jag kan kolla live-tillgänglighet och priser, svara på frågor om check-in (${h.checkinTime}), check-out (${h.checkoutTime}) och avbokningsregler, eller registrera en bokningsförfrågan.`,
    quotaLabel: (r, l) => (l >= 999999 ? 'Obegränsat' : `${r}/${l} meddelanden`),
    toolAvailability: 'Tillgänglighet kontrollerad',
    toolBooking: 'Bokningsförfrågan skapad',
    quickPrompts: [
      'Vilka bekvämligheter erbjuder ni?',
      'Vad har ni för avbokningsregler?',
      'Har ni ledigt för 2 gäster 15–18 juli?',
    ],
    clearConfirm: 'Starta ny konversation och rensa historik?',
    errorGeneric: 'Kommunikationsfel. Försök igen.',
    connecting: 'Ansluter till AI Concierge...',
  },
  de: {
    badge: 'NESTOHOST • HOTEL AI DEMO',
    heroTitle: 'Wählen Sie ein Hotel für die Live-Demo des AI Concierge',
    heroSubtitle:
      'Jeder Assistent greift live auf PostgreSQL-Hoteldaten zu, um Verfügbarkeiten zu prüfen, Preise zu berechnen und Buchungsanfragen anzulegen.',
    adminLink: 'Admin • Buchungen',
    loading: 'Hotels werden aus der Datenbank geladen...',
    errorTitle: 'Hotels konnten nicht geladen werden',
    retry: 'Erneut versuchen',
    empty: 'Keine aktiven Hotels in der Datenbank gefunden.',
    roomsTotal: (n) => `${n} Zimmer`,
    fromPrice: (p, c) => `Ab ${p} ${c}/Nacht`,
    checkInOut: 'Check-in / Check-out',
    roomTypesLabel: 'Zimmertypen',
    upToGuests: (n) => `bis ${n} Gäste`,
    startChat: 'AI-Chat starten →',
    backToHotels: '← Hotels',
    newChat: 'Neuer Chat',
    placeholder: 'Fragen zu Verfügbarkeit, Preisen, Ausstattung oder Buchung...',
    send: 'Senden',
    typing: 'Assistent prüft...',
    welcome: (h) =>
      `Willkommen im ${h.name}! Ich bin Ihr digitaler Buchungsassistent. Ich prüfe Live-Verfügbarkeiten und Preise, informiere über Check-in (${h.checkinTime}), Check-out (${h.checkoutTime}), Ausstattung und Stornierungsbedingungen oder erstelle eine Buchungsanfrage.`,
    quotaLabel: (r, l) => (l >= 999999 ? 'Unbegrenzt' : `${r}/${l} Nachrichten`),
    toolAvailability: 'Live-Verfügbarkeit geprüft',
    toolBooking: 'Buchungsanfrage erstellt',
    quickPrompts: [
      'Welche Ausstattung bieten Sie?',
      'Wie sind die Stornierungsbedingungen?',
      'Gibt es freie Zimmer für 2 Gäste vom 15.–18. Juli?',
    ],
    clearConfirm: 'Neues Gespräch starten und Verlauf löschen?',
    errorGeneric: 'Kommunikationsfehler. Bitte erneut versuchen.',
    connecting: 'Verbindung zum AI Concierge...',
  },
};
