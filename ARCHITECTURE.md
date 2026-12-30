# Αρχιτεκτονική Εφαρμογής (`ARCHITECTURE.md`)

Συνοπτική τεχνική τεκμηρίωση του project για ανάπτυξη, συντήρηση και εγκατάσταση σε VPS.

---

## 1. Δομή Φακέλων

Σημείωση: Στο `tsconfig.json` το alias `@/*` δείχνει στη ρίζα του project (`"./*"`), οπότε imports τύπου `@/lib/moderation` αντιστοιχούν στον φάκελο `lib/` της ρίζας.

```text
.
├── components/                 # Κύρια UI components του chat
│   ├── ChatInterface.tsx       # Κεντρική διεπαφή chat, auth, streaming & smooth typewriter buffer
│   ├── MessageBubble.tsx       # Εμφάνιση μηνυμάτων χρήστη / χαρακτήρα
│   ├── StorageControls.tsx     # Έλεγχοι λογαριασμού, σύνδεσης/εγγραφής και συνεδριών
│   ├── BlockedListModal.tsx    # Διαχείριση αποκλεισμένων χαρακτήρων
│   ├── LanguageDropdown.tsx    # Επιλογή γλώσσας (el, en, sv, de)
│   └── AgeGate.tsx             # Επιβεβαίωση ηλικίας (18+)
├── lib/                        # Κοινές βιβλιοθήκες (imports μέσω @/lib/...)
│   ├── firebase.ts             # Ρύθμιση Firebase Client SDK (browser)
│   ├── firebaseAdmin.ts        # Αρχικοποίηση Firebase Admin SDK (server)
│   ├── serverAuth.ts           # Επαλήθευση Bearer ID token & έλεγχος αποκλεισμού (isBlocked)
│   ├── moderation.ts           # Φιλτράρισμα επικίνδυνου/απαγορευμένου περιεχομένου
│   ├── chatMemory.ts           # Κανόνες μνήμης, retention ανά ρόλο & κανονικοποίηση μηνυμάτων
│   ├── i18n.ts                 # Ρυθμίσεις γλωσσών (el, en, sv, de)
│   └── chatsStore.ts           # Βοηθητικές συναρτήσεις αποθήκευσης chats
├── src/
│   ├── app/
│   │   ├── page.tsx            # Κύρια σελίδα chat
│   │   ├── layout.tsx          # Βασικό layout εφαρμογής
│   │   ├── globals.css         # Καθολικά styles
│   │   ├── admin/
│   │   │   └── page.tsx        # Admin Panel (διαχείριση χρηστών/ρόλων & χαρακτήρων)
│   │   └── api/
│   │       ├── chat/
│   │       │   └── route.ts    # Κύριο API: GET (quota/ιστορικό), POST (AI streaming), DELETE (καθαρισμός)
│   │       ├── characters/
│   │       │   └── route.ts    # Δημόσια λίστα ενεργών χαρακτήρων
│   │       ├── uploads/[filename]/
│   │       │   └── route.ts    # Σερβίρισμα ανεβασμένων εικόνων χαρακτήρων
│   │       ├── admin/
│   │       │   ├── users/route.ts               # Λίστα χρηστών & αλλαγή ρόλου (free/vip/unlimited)
│   │       │   ├── characters/route.ts          # CRUD χαρακτήρων AI στο Firestore
│   │       │   ├── translate-character/route.ts # Αυτόματη μετάφραση χαρακτήρα (EN, SE, DE) μέσω AI
│   │       │   └── upload/route.ts              # Ανέβασμα avatar χαρακτήρων
│   │       └── storage/        # Βοηθητικά endpoints συνεδριών/αποθήκευσης
│   ├── components/             # CharacterGrid, CharacterAvatar
│   ├── data/                   # Προκαθορισμένοι χαρακτήρες & μεταφράσεις
│   ├── lib/                    # chatsStore.ts
│   └── types/                  # TypeScript types (Character)
├── public/                     # Στατικά assets (avatars & uploads/characters)
├── firestore.rules             # Κανόνες ασφαλείας Firestore
└── .env.example                # Πρότυπο μεταβλητών περιβάλλοντος
```

---

## 2. Σύστημα Ορίων Μηνυμάτων (Quotas & Roles)

Τα όρια υπολογίζονται και επιβάλλονται στον server (`src/app/api/chat/route.ts`) βάσει του εγγράφου `users/{uid}` στο Firestore:

| Ρόλος / Τύπος | Πεδίο / Όριο | Τρόπος υπολογισμού |
| :--- | :--- | :--- |
| **`anonymous`** (χωρίς email) | **10 μηνύματα συνολικά** | Μετριέται το `totalMessages` (δεν μηδενίζεται ημερησίως). |
| **`free`** (εγγεγραμμένος) | **30 μηνύματα / ημέρα** | Μετριέται το `dailyMessagesCount` σε σχέση με το `lastMessageDate` (`YYYY-MM-DD`, UTC). |
| **`vip`** | **`customDailyLimit = 600` / ημέρα** | Ορίζεται από το Admin Panel (`/api/admin/users`). Μπορεί να προσαρμοστεί ανά χρήστη στο Firestore. |
| **`unlimited`** | **`customDailyLimit = 999999` / ημέρα** | Ορίζεται από το Admin Panel (`/api/admin/users`). Εμφανίζεται ως `∞` / απεριόριστα στο UI. |

### Ροή ελέγχου και χρέωσης
1. **`GET /api/chat`**: Επιστρέφει `remainingMessages`, `limit`, `isAnonymous`, `role` και `retentionDays` (και αν υπάρχει `characterId`, φορτώνει και το ιστορικό/μνήμη).
2. **`POST /api/chat`**:
   - Ελέγχει authentication και `isBlocked` (`verifyAuthenticatedUser`).
   - Ελέγχει αν ο χρήστης έχει εξαντλήσει το όριο → επιστρέφει HTTP **`429`** με `code: 'LIMIT_EXCEEDED'`.
   - Ελέγχει ασφάλεια περιεχομένου (`checkContentSafety`) → αν απορριφθεί, HTTP **`400`**.
   - **Ο μετρητής αυξάνεται μόνο αφού ολοκληρωθεί επιτυχώς το AI stream** και παραχθεί μη κενή απάντηση (`incrementUserQuota`).
   - Αν αλλάξει η ημέρα (`lastMessageDate !== todayDateStr`), ο ημερήσιος μετρητής μηδενίζεται αυτόματα.

---

## 3. Μνήμη Συνομιλιών & Διάρκεια Διατήρησης (Retention)

Το ιστορικό και η μακροχρόνια μνήμη ανά χρήστη και χαρακτήρα αποθηκεύονται στο Firestore στο path:

```text
users/{uid}/chats/{characterId}
```

### Διάρκεια διατήρησης (`RETENTION_DAYS_BY_ROLE` στο `lib/chatMemory.ts`)
| Ρόλος | Διάρκεια διατήρησης |
| :--- | :--- |
| **`anonymous`** | **1 ημέρα** |
| **`free`** | **30 ημέρες (~1 μήνας)** |
| **`vip`** | **90 ημέρες (~3 μήνες)** |
| **`unlimited`** | **90 ημέρες (~3 μήνες)** |

Κάθε αποθήκευση ανανεώνει το πεδίο `expiresAt`. Αν κατά το `GET` ή `POST` διαπιστωθεί ότι `Date.now() > expiresAt` (`isChatExpired`), η συνομιλία και η σύνοψη καθαρίζονται αυτόματα (`buildClearedChatPayload`).

### Παράθυρο συζήτησης & `memorySummary`
- **`MEMORY_WINDOW_MESSAGES = 15`**: Στο AI μοντέλο αποστέλλονται τα **15 πιο πρόσφατα μηνύματα** της συνομιλίας.
- **`MAX_STORED_MESSAGES = 300`**: Κρατιούνται το πολύ 300 μηνύματα στο έγγραφο chat του Firestore.
- **`MEMORY_SUMMARY_INTERVAL = 12`**: Κάθε 12 νέα μηνύματα από την τελευταία σύνοψη (`newTotalCount - lastSummarizedCount >= 12`), εκτελείται στο παρασκήνιο (`updateMemorySummaryInBackground`) ενημέρωση του `memorySummary` συνδυάζοντας την παλιά σύνοψη με τα πρόσφατα μηνύματα (έως 5 σύντομες προτάσεις).
- **`SUMMARY_LOCK_MS = 60_000`**: Αποτρέπει ταυτόχρονες/διπλές κλήσεις σύνοψης μέσα σε 60 δευτερόλεπτα (`summaryInProgressAt`).
- Όταν υπάρχει `memorySummary`, προστίθεται αυτόματα στο `system` prompt ώστε ο χαρακτήρας να θυμάται σημαντικά γεγονότα, ονόματα και προτιμήσεις από παλαιότερες συζητήσεις.

---

## 4. Streaming & Αξιοπιστία Σύνδεσης AI API

- Το `src/app/api/chat/route.ts` τρέχει σε Node.js runtime (`export const runtime = 'nodejs'`).
- Οι κλήσεις προς το AI API (π.χ. Featherless) γίνονται μέσω του ενσωματωμένου **`node:https` / `node:http` (HTTP/1.1)** με `Agent({ keepAlive: false })` και header `Connection: 'close'`, για να αποφεύγονται σφάλματα HTTP/2 (`ERR_HTTP2_STREAM_ERROR` / `NGHTTP2_INTERNAL_ERROR`).
- Πριν επιστραφεί η απάντηση στον client, γίνεται pre-read του upstream stream μέχρι το πρώτο πραγματικό κομμάτι κειμένου (περνώντας από `createThinkTagFilter` και `sanitizeForeignCharacters`). Αν το primary μοντέλο αποτύχει ή επιστρέψει κενό stream πριν στείλει κείμενο, γίνεται αυτόματο fallback στο επόμενο target.
- Η απάντηση προς το frontend είναι ζωντανό stream `Content-Type: text/plain; charset=utf-8` και κλείνει με την ειδική γραμμή:
  ```text
  \n__META__:{"remainingMessages":...,"limit":...,"isAnonymous":...}
  ```
- Στο `components/ChatInterface.tsx`, το `handleSubmit` διαβάζει το stream με `getReader()` και εμφανίζει το κείμενο ομαλά με typewriter buffer (`setInterval` κάθε `25ms`, 1–2 χαρακτήρες τη φορά), κρύβοντας το `\n__META__:` και ενημερώνοντας το υπόλοιπο μηνυμάτων μόλις ολοκληρωθεί η εμφάνιση.

---

## 5. Μεταβλητές Περιβάλλοντος (`.env.local` στον VPS)

Αντιγράψτε το `.env.example` σε `.env.local` και συμπληρώστε τις παρακάτω μεταβλητές:

### AI / Featherless API
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `AI_API_BASE_URL` | Ναι* | Base URL του OpenAI-compatible API (default: `https://api.featherless.ai/v1`). *Στο `translate-character` υποστηρίζεται και `AI_BASE_URL` ως εναλλακτική. |
| `AI_API_KEY` | Ναι | API key για το AI provider (`Authorization: Bearer ...`). |
| `AI_MODEL_NAME` | Όχι | Primary μοντέλο (default στον κώδικα: `zetasepic/Qwen2.5-72B-Instruct-abliterated`). |
| `AI_FALLBACK_MODELS` | Όχι | Λίστα εφεδρικών μοντέλων διαχωρισμένων με κόμμα (`,`). |
| `AI_TARGETS` | Όχι | Προαιρετικό JSON array για πλήρη ορισμό πολλαπλών targets (`name`, `baseUrl`, `apiKey`, `model`, `timeoutMs`). Αν οριστεί έγκυρα, υπερισχύει των `AI_MODEL_NAME` / `AI_FALLBACK_MODELS`. |
| `AI_REQUEST_TIMEOUT_MS` | Όχι | Timeout σε ms μέχρι να ληφθούν τα headers της απόκρισης (default: `25000`). |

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
| `FIREBASE_PRIVATE_KEY` | Ναι | Private key του service account (με escaped `\n`, τα οποία μετατρέπονται αυτόματα σε πραγματικές αλλαγές γραμμής). |

### Διαχείριση & Ασφάλεια (Admin)
| Μεταβλητή | Υποχρεωτική | Περιγραφή |
| :--- | :---: | :--- |
| `ADMIN_EMAIL` | Ναι (για `/admin`) | Email του διαχειριστή που επιτρέπεται να καλεί τα `/api/admin/users`, `/api/admin/characters`, `/api/admin/translate-character` και `/api/admin/upload`. |
| `ADMIN_API_SECRET` | Προαιρετική | Υπάρχει στο `.env.example` για το `/api/admin/block-user` (σημείωση: το συγκεκριμένο route δεν περιλαμβάνεται στον τρέχοντα φάκελο API routes). |
