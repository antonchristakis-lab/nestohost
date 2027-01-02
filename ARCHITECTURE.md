# Αρχιτεκτονική Εφαρμογής — NestoHost (`ARCHITECTURE.md`)

Συνοπτική τεχνική τεκμηρίωση του **NestoHost** (πολυγλωσσική SaaS πλατφόρμα AI Concierge, κρατήσεων και αιτημάτων επισκεπτών για ξενοδοχεία) για ανάπτυξη, συντήρηση και εγκατάσταση σε VPS.

---

## 1. Δομή Φακέλων

Σημείωση: Στο `tsconfig.json` το alias `@/*` δείχνει στη ρίζα του project (`"./*"`), οπότε imports τύπου `@/lib/prisma` αντιστοιχούν στον φάκελο `lib/` της ρίζας.

```text
.
├── prisma/
│   ├── schema.prisma           # Σχήμα PostgreSQL (Hotel, RoomType, BookingInquiry, GuestRequest, HotelOwner)
│   └── seed.ts                 # Αρχικά δεδομένα ξενοδοχείων/δωματίων
├── components/                 # Κοινά UI components του chat
│   ├── ChatInterface.tsx       # Κύρια διεπαφή AI Concierge (demo & widgetMode)
│   ├── MessageBubble.tsx       # Εμφάνιση μηνυμάτων επισκέπτη / βοηθού
│   ├── LanguageDropdown.tsx    # Επιλογή γλώσσας (9 γλώσσες)
│   └── StorageControls.tsx     # Έλεγχοι συνεδρίας / λογαριασμού
├── lib/                        # Κοινές βιβλιοθήκες (imports μέσω @/lib/...)
│   ├── prisma.ts               # Singleton Prisma Client (PostgreSQL)
│   ├── firebase.ts             # Firebase Client SDK (browser)
│   ├── firebaseAdmin.ts        # Firebase Admin SDK (server)
│   ├── serverAuth.ts           # Επαλήθευση Bearer ID token & isBlocked
│   ├── adminAuth.ts            # Επαλήθευση διαχειριστή (ADMIN_EMAIL)
│   ├── ownerAuth.ts            # Επαλήθευση ιδιοκτήτη & tenant scoping
│   ├── moderation.ts           # Φιλτράρισμα περιεχομένου
│   ├── chatMemory.ts           # Retention ανά ρόλο & κανόνες μνήμης
│   ├── hotelTools.ts           # System prompt, AI tools & PostgreSQL queries
│   ├── hotelTypes.ts           # TypeScript DTOs ξενοδοχείων
│   ├── hotelChatStrings.ts     # Πολυγλωσσικά κείμενα chat UI
│   ├── guestRequestTypes.ts    # Κατηγορίες & statuses αιτημάτων
│   ├── adminHotelHelpers.ts    # Helpers διαχείρισης ξενοδοχείων
│   ├── translate.ts            # Αυτόματη μετάφραση αιτημάτων μέσω AI
│   ├── notifications.ts        # Διανομή ειδοποιήσεων & WhatsApp Cloud API
│   ├── notificationTypes.ts    # Κανάλια (TELEGRAM, WHATSAPP, BOTH, NONE)
│   ├── telegram.ts             # Αποστολή HTML ειδοποιήσεων (Telegram Bot API)
│   ├── alertStrings.ts         # Πολυγλωσσικά κείμενα ειδοποιήσεων
│   ├── i18n.ts                 # 9 γλώσσες (el, en, de, it, es, pt, fr, hr, sr)
│   ├── portalI18n.ts           # Πολυγλωσσικά κείμενα Owner Portal
│   └── chatsStore.ts           # Βοηθητικές συναρτήσεις αποθήκευσης chats
├── src/
│   ├── app/
│   │   ├── page.tsx            # Αρχική σελίδα (κατάλογος ξενοδοχείων + chat)
│   │   ├── layout.tsx          # Βασικό layout εφαρμογής
│   │   ├── globals.css         # Καθολικά styles
│   │   ├── widget/[hotelSlug]/page.tsx  # Embeddable Widget (Server Page)
│   │   ├── portal/page.tsx     # Owner Portal
│   │   ├── admin/page.tsx      # Admin Panel
│   │   └── api/
│   │       ├── hotels/route.ts                     # GET ενεργά ξενοδοχεία
│   │       ├── chat/route.ts                       # GET/POST/DELETE AI Concierge
│   │       ├── widget/[slug]/requests/route.ts     # POST αίτημα από Widget
│   │       ├── uploads/[filename]/route.ts         # Σερβίρισμα ανεβασμένων αρχείων
│   │       ├── portal/                             # me, bookings, requests, rooms, notifications
│   │       ├── admin/                              # hotels, owners, rooms, bookings, users, upload
│   │       └── storage/                            # login, register, session, sync, wipe
│   └── components/             # HotelCard, WidgetChatClient, GuestRequestButton,
│                               # Portal*Tab, AdminHotelsTab, AdminHotelOwnersSection, AdminBookingsTab
├── public/                     # Στατικά assets
├── firestore.rules             # Κανόνες ασφαλείας Firestore
├── Dockerfile                  # Ρύθμιση container deployment
└── .env.example                # Πρότυπο μεταβλητών περιβάλλοντος
```

---

## 2. Μοντέλο Δεδομένων, Πρόσβαση & Όρια Μηνυμάτων

Η εφαρμογή συνδυάζει δύο βάσεις δεδομένων:
- **PostgreSQL (μέσω Prisma — `prisma/schema.prisma`, `lib/prisma.ts`)**: `Hotel`, `RoomType`, `BookingInquiry`, `GuestRequest`, `HotelOwner`.
- **Firebase Auth & Firestore (`lib/firebase.ts`, `lib/firebaseAdmin.ts`)**: αυθεντικοποίηση χρηστών, όρια μηνυμάτων (`users/{uid}`) και ιστορικό/μνήμη συνομιλιών (`users/{uid}/chats/{hotelId}`).

### Επίπεδα πρόσβασης & ασφάλεια
- **Επισκέπτες (`/`, `/widget/[hotelSlug]`)**: `verifyAuthenticatedUser` (`lib/serverAuth.ts`) για `/api/chat` + rate limiting ανά IP (20 req/λεπτό στο `/api/chat`, 10 req/λεπτό στο `/api/widget/[slug]/requests`).
- **Ιδιοκτήτες ξενοδοχείων (`/portal`)**: `verifyOwner` (`lib/ownerAuth.ts`) με αυστηρό tenant scoping (`hotelIds`), απαίτηση επιβεβαιωμένου email (`email_verified === true`) και αυτόματη σύνδεση `firebaseUid` σε ενεργή εγγραφή `HotelOwner`.
- **Διαχειριστής (`/admin`)**: `verifyAdminEmail` (`lib/adminAuth.ts`) βάσει `ADMIN_EMAIL`.

### Όρια μηνυμάτων AI Concierge (`src/app/api/chat/route.ts`)
| Ρόλος / Τύπος | Πεδίο / Όριο | Τρόπος υπολογισμού |
| :--- | :--- | :--- |
| **`anonymous`** (χωρίς email) | **10 μηνύματα συνολικά** | Μετριέται το `totalMessages` (δεν μηδενίζεται ημερησίως). |
| **`free`** (εγγεγραμμένος) | **30 μηνύματα / ημέρα** | Μετριέται το `dailyMessagesCount` ανά `lastMessageDate` (`YYYY-MM-DD`, UTC). Χρήστες με `password` χωρίς επιβεβαιωμένο email λαμβάνουν `403` (`EMAIL_NOT_VERIFIED`). |
| **`vip`** | **`customDailyLimit = 600` / ημέρα** | Ορίζεται από το Admin Panel (`/api/admin/users`). |
| **`unlimited`** | **`customDailyLimit = 999999` / ημέρα** | Ορίζεται από το Admin Panel (`/api/admin/users`). |

- Σε εξάντληση ορίου επιστρέφεται HTTP **`429`** (`LIMIT_EXCEEDED`). Σε απόρριψη περιεχομένου (`checkContentSafety` στο `lib/moderation.ts`) επιστρέφεται HTTP **`400`**.
- **Ο μετρητής αυξάνεται μόνο μετά από επιτυχημένη απάντηση AI** (`incrementUserQuota`).

---

## 3. Μνήμη Συνομιλιών, Πολυγλωσσία & Ειδοποιήσεις

### Μνήμη & Retention (`lib/chatMemory.ts`)
Το ιστορικό και η μακροχρόνια σύνοψη ανά χρήστη και ξενοδοχείο αποθηκεύονται στο Firestore στο `users/{uid}/chats/{hotelId}`:

| Ρόλος | Διάρκεια διατήρησης (`RETENTION_DAYS_BY_ROLE`) |
| :--- | :--- |
| **`anonymous`** | **1 ημέρα** |
| **`free`** | **30 ημέρες** |
| **`vip` / `unlimited`** | **90 ημέρες** |

- `MEMORY_WINDOW_MESSAGES = 15`: αποστέλλονται τα 15 πιο πρόσφατα μηνύματα στο AI μοντέλο.
- `MAX_STORED_MESSAGES = 300`: μέγιστος αριθμός αποθηκευμένων μηνυμάτων ανά συνομιλία.
- `MEMORY_SUMMARY_INTERVAL = 12` / `SUMMARY_LOCK_MS = 60_000`: κάθε 12 νέα μηνύματα ενημερώνεται ασύγχρονα το `memorySummary` στο παρασκήνιο (ημερομηνίες, άτομα, προτιμήσεις, κωδικοί αιτημάτων). Αν `Date.now() > expiresAt`, η συνομιλία καθαρίζεται αυτόματα.

### Πολυγλωσσία & Αυτόματη Μετάφραση
- Υποστηρίζονται **9 γλώσσες** (`SUPPORTED_LOCALES` στο `lib/i18n.ts`, default `en`): `el`, `en`, `de`, `it`, `es`, `pt`, `fr`, `hr`, `sr`.
- Κάθε εισερχόμενο αίτημα επισκέπτη (`GuestRequest`) μεταφράζεται αυτόματα στη `defaultLanguage` του ξενοδοχείου μέσω `translateTextToHotelLanguage` (`lib/translate.ts`). Αν διαφέρει η γλώσσα, αποθηκεύεται με μορφή `"<μετάφραση> (<πρωτότυπο>)"`.

### Ειδοποιήσεις Ξενοδόχου (`lib/notifications.ts`, `lib/telegram.ts`)
Κάθε ξενοδοχείο ρυθμίζει το `notificationChannel` (`TELEGRAM`, `WHATSAPP`, `BOTH`, `NONE`) από το `/portal`:
- **Telegram**: `sendTelegramAlert` (`lib/telegram.ts`) στέλνει HTML μήνυμα μέσω Telegram Bot API (timeout `5s`).
- **WhatsApp**: `sendWhatsAppAlert` (`lib/notifications.ts`) στέλνει template message μέσω Meta WhatsApp Cloud API (`v21.0`, timeout `8s`).
- Σε αποτυχία αποστολής ειδοποίησης δεν διακόπτεται η ροή προς τον επισκέπτη (η εγγραφή στη PostgreSQL παραμένει κανονικά).

---

## 4. AI Concierge, Function Calling & Αξιοπιστία Σύνδεσης

- Το `src/app/api/chat/route.ts` τρέχει σε Node.js runtime (`export const runtime = 'nodejs'`).
- Οι κλήσεις προς το OpenAI-compatible AI API (π.χ. Featherless) γίνονται με **απλό JSON αίτημα (`stream: false`)** μέσω `node:https` / `node:http` (HTTP/1.1) με `Agent({ keepAlive: false })` και `Connection: 'close'`, αποφεύγοντας σφάλματα HTTP/2 (`ERR_HTTP2_STREAM_ERROR`).
- Υποστηρίζεται **retry** σε παροδικά σφάλματα (`429`, `503`, `408`, `5xx`, timeout/reset) και **αυτόματο fallback** στα επόμενα targets (`AI_TARGETS` ή `AI_FALLBACK_MODELS`).
- **Tool-calling loop (`MAX_TOOL_CALL_ROUNDS = 4`)** με `HOTEL_CHAT_TOOLS` από `lib/hotelTools.ts` (το `hotelId` κλειδώνεται πάντα server-side):
  - `check_availability` → `checkAvailabilityAndPrice`: live διαθεσιμότητα & εκτίμηση κόστους από PostgreSQL.
  - `create_booking_inquiry` → `createBookingInquiry`: καταχώριση `BookingInquiry` (`PENDING`) + ειδοποίηση ξενοδόχου.
  - `create_guest_request` → `createGuestRequest`: αυτόματη μετάφραση + καταχώριση `GuestRequest` (`OPEN`) + ειδοποίηση ξενοδόχου.
- Οι απαντήσεις καθαρίζονται με `stripThinkingBlocks` και `sanitizeForeignCharacters` (διατηρώντας λατινικούς, ελληνικούς και κυριλλικούς χαρακτήρες για `sr`).
- Το `POST /api/chat` επιστρέφει JSON `{ reply, remainingMessages, limit, isAnonymous, hotelId, hotelSlug, toolCallsUsed }` στο `components/ChatInterface.tsx`.

---

## 5. Μεταβλητές Περιβάλλοντος (`.env.local` στον VPS)

Αντιγράψτε το `.env.example` σε `.env.local` και συμπληρώστε τις παρακάτω μεταβλητές:

### Βάση Δεδομένων (PostgreSQL / Prisma)
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ναι | Connection string της PostgreSQL για το Prisma (`prisma/schema.prisma`). |

### AI / Featherless API
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `AI_API_BASE_URL` | Ναι | Base URL του OpenAI-compatible API (default: `https://api.featherless.ai/v1`). |
| `AI_API_KEY` | Ναι | API key για το AI provider (`Authorization: Bearer ...`) — χρησιμοποιείται σε chat & μετάφραση αιτημάτων. |
| `AI_MODEL_NAME` | Όχι | Primary μοντέλο (default στον κώδικα: `zetasepic/Qwen2.5-72B-Instruct-abliterated`). |
| `AI_FALLBACK_MODELS` | Όχι | Λίστα εφεδρικών μοντέλων διαχωρισμένων με κόμμα (`,`). |
| `AI_TARGETS` | Όχι | Προαιρετικό JSON array targets (`name`, `baseUrl`, `apiKey`, `model`, `timeoutMs`). Υπερισχύει των `AI_MODEL_NAME` / `AI_FALLBACK_MODELS`. |
| `AI_REQUEST_TIMEOUT_MS` | Όχι | Timeout σε ms για απάντηση AI (default: `25000`). |

### Firebase Client (Browser-side)
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Ναι | API key του Firebase web app. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Ναι | Auth domain (π.χ. `your-project.firebaseapp.com`). |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Ναι | Project ID του Firebase. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Ναι | Storage bucket του Firebase. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Ναι | Messaging sender ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Ναι | App ID του Firebase web app. |

### Firebase Admin (Server-side)
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `FIREBASE_PROJECT_ID` | Ναι | Project ID για το Firebase Admin SDK. |
| `FIREBASE_CLIENT_EMAIL` | Ναι | Service account email. |
| `FIREBASE_PRIVATE_KEY` | Ναι | Private key του service account (με escaped `\n`). |

### Ειδοποιήσεις (Telegram & WhatsApp)
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `TELEGRAM_BOT_TOKEN` | Προαιρετική | Token του Telegram Bot για ειδοποιήσεις νέων αιτημάτων/κρατήσεων. |
| `TELEGRAM_CHAT_ID` | Προαιρετική | Προεπιλεγμένο Chat ID (αν δεν ορίζεται ανά ξενοδοχείο στο `telegramChatId`). |
| `WHATSAPP_ACCESS_TOKEN` | Προαιρετική | Access token του Meta WhatsApp Cloud API. |
| `WHATSAPP_PHONE_NUMBER_ID` | Προαιρετική | Phone Number ID του Meta WhatsApp Business. |
| `WHATSAPP_TEMPLATE_NAME` | Προαιρετική | Εγκεκριμένο template name (default: `hello_world` στα `en_US`). |
| `WHATSAPP_TEMPLATE_LANG` | Προαιρετική | Κωδικός γλώσσας template (default: `el`). |

### Διαχείριση & Ασφάλεια (Admin)
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `ADMIN_EMAIL` | Ναι (για `/admin`) | Email διαχειριστή με πρόσβαση στα `/api/admin/*` (`lib/adminAuth.ts`). |
| `ADMIN_API_SECRET` | Προαιρετική | Υπάρχει στο `.env.example` ως εφεδρικό μυστικό διαχείρισης (δεν χρησιμοποιείται στα ενεργά routes). |


---

## 6. Οπτικά Διαγράμματα Ροής

> Σημείωση: Τα παρακάτω διαγράμματα αποτυπώνουν την **τρέχουσα** δομή αρχείων του NestoHost (ξενοδοχεία, Prisma/PostgreSQL, Widget και ειδοποιήσεις Telegram/WhatsApp).

### 1) Αίτημα επισκέπτη από το κουμπί Widget (από την οθόνη μέχρι τη βάση και το Telegram)

```mermaid
flowchart TD
    A["Οθόνη επισκέπτη (Widget)<br/>src/components/GuestRequestButton.tsx"] -->|"POST /api/widget/[slug]/requests"| B["API Route αιτημάτων<br/>src/app/api/widget/[slug]/requests/route.ts"]
    B --> C{"Έλεγχος rate limit<br/>& εγκυρότητας πεδίων"}
    C -->|"Μη έγκυρο / 429"| A
    C -->|"Έγκυρο"| D["Εύρεση ενεργού ξενοδοχείου<br/>lib/prisma.ts (πίνακας Hotel)"]
    D --> E[("PostgreSQL<br/>prisma/schema.prisma")]
    D --> F["Αυτόματη μετάφραση μηνύματος<br/>lib/translate.ts (translateTextToHotelLanguage)"]
    F --> G["Δημιουργία GuestRequest (OPEN)<br/>lib/prisma.ts"]
    G --> E
    G --> H["Κεντρικός διανομέας ειδοποιήσεων<br/>lib/notifications.ts (sendHotelierAlert)"]
    H -->|"TELEGRAM / BOTH"| I["Αποστολή HTML μηνύματος<br/>lib/telegram.ts (sendTelegramAlert)"]
    H -->|"WHATSAPP / BOTH"| J["Αποστολή template<br/>lib/notifications.ts (sendWhatsAppAlert)"]
    I --> K["Telegram Bot API<br/>(Οθόνη ξενοδόχου)"]
    J --> L["Meta WhatsApp Cloud API<br/>(Οθόνη ξενοδόχου)"]
    G -->|"Επιστροφή JSON (κωδικός αιτήματος)"| A
```

### 2) Αίτημα ή κράτηση μέσω AI Chat (από την οθόνη μέχρι τη βάση και το Telegram)

```mermaid
flowchart TD
    A["Οθόνη συνομιλίας<br/>components/ChatInterface.tsx"] -->|"POST /api/chat (Bearer token)"| B["Κύριο Chat API<br/>src/app/api/chat/route.ts"]
    B --> C["Έλεγχος ταυτότητας & ασφάλειας<br/>lib/serverAuth.ts & lib/moderation.ts"]
    C --> D["Δημιουργία prompt & εργαλείων AI<br/>lib/hotelTools.ts (buildHotelSystemPrompt)"]
    D --> E["AI API (Function Calling)"]
    E -->|"check_availability"| F["Έλεγχος διαθεσιμότητας<br/>lib/hotelTools.ts (checkAvailabilityAndPrice)"]
    E -->|"create_booking_inquiry"| G["Νέα κράτηση (PENDING)<br/>lib/hotelTools.ts (createBookingInquiry)"]
    E -->|"create_guest_request"| H["Νέο αίτημα (OPEN) + μετάφραση<br/>lib/hotelTools.ts & lib/translate.ts"]
    F --> I[("PostgreSQL μέσω lib/prisma.ts<br/>prisma/schema.prisma")]
    G --> I
    H --> I
    G --> J["Ειδοποίηση ξενοδόχου<br/>lib/notifications.ts (sendHotelierAlert)"]
    H --> J
    J --> K["Telegram<br/>lib/telegram.ts (sendTelegramAlert)"]
    J --> L["WhatsApp<br/>lib/notifications.ts (sendWhatsAppAlert)"]
    B --> M["Αποθήκευση ιστορικού<br/>lib/firebaseAdmin.ts (Firestore)"]
    B -->|"JSON απάντηση (reply & toolCallsUsed)"| A
```

### 3) Πώς φορτώνει μια σελίδα

```mermaid
flowchart TD
    subgraph HOME ["Αρχική Σελίδα (/)"]
        U1["Browser ανοίγει /"] --> L1["Κοινό περίβλημα σελίδας<br/>src/app/layout.tsx & src/app/globals.css"]
        L1 --> P1["Client Page<br/>src/app/page.tsx"]
        P1 -->|"fetch('/api/hotels')"| API1["API λίστας ξενοδοχείων<br/>src/app/api/hotels/route.ts"]
        API1 --> DB1["lib/prisma.ts → PostgreSQL<br/>(Hotel & RoomType στο prisma/schema.prisma)"]
        DB1 -->|"JSON hotels"| P1
        P1 --> C1["Εμφάνιση καρτών ξενοδοχείων<br/>src/components/HotelCard.tsx"]
        C1 -->|"Κλικ σε ξενοδοχείο"| CHAT1["components/ChatInterface.tsx<br/>(Firebase auth: lib/firebase.ts)"]
    end

    subgraph WIDGET ["Σελίδα Widget (/widget/[hotelSlug])"]
        U2["Browser / iframe ανοίγει<br/>/widget/[hotelSlug]?lang=...&unit=..."] --> L2["Κοινό περίβλημα σελίδας<br/>src/app/layout.tsx & src/app/globals.css"]
        L2 --> P2["Server Page<br/>src/app/widget/[hotelSlug]/page.tsx"]
        P2 --> HT["Ανάκτηση δεδομένων ξενοδοχείου<br/>lib/hotelTools.ts (getHotelContext)"]
        HT --> DB2["lib/prisma.ts → PostgreSQL<br/>(Hotel & RoomType στο prisma/schema.prisma)"]
        DB2 --> P2
        P2 --> WC["src/components/WidgetChatClient.tsx"]
        WC --> CHAT2["components/ChatInterface.tsx<br/>(+ src/components/GuestRequestButton.tsx)"]
    end
```
