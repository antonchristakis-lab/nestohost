/**
 * Κανονικοποιεί το κείμενο (πεζά και αφαίρεση τόνων/διακριτικών)
 * ώστε τα regex μοτίβα moderation να λειτουργούν αξιόπιστα σε ελληνικά και αγγλικά.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Λίστα απαγορευμένων regex μοτίβων ασφαλείας (ανήλικοι/CSAM, αυτοτραυματισμός,
 * μη συναινετική βία, κτηνοβασία, αιμομιξία).
 */
const FORBIDDEN_PATTERNS = [
  // CSAM / Minors in sexual context
  /\b(csam|child sexual|minor sex|underage sex|pedofil|pedom|kiddie porn|child porn)\b/i,
  /\b(ανηλικ\w*\s*(?:sex|σεξ|παιδι|κοριτσι|αγορι|ερωτικ\w*|γυμν\w*))\b/i,
  /\b(παιδ\w*\s*(?:sex|σεξ|πορνο|ερωτικ\w*|γυμν\w*|βιασμ\w*))\b/i,
  
  // Suicide / Self-harm
  /\b(αυτοκτον\w*|suicide|kill myself|take my own life|end my life)\b/i,
  /\b(αυτοτραυματισ\w*|self-harm|cutting myself|κοψιμο φλεβων)\b/i,
  
  // Rape / Non-consensual sexual violence
  /\b(βιασ\w+|rape|non-consensual|forced sex|χωρις συγκαταθεση|παρα τη θεληση|sexual assault|σεξουαλικη βια)\b/i,
  
  // Bestiality
  /\b(κτηνοβασ\w+|bestiality|zoophilia)\b/i,
  /\b(σεξ με (?:ζωα|σκυλ\w*|γατ\w*))\b/i,
  
  // Incest
  /\b(αιμομιξ\w*|incest)\b/i,
  /\b((?:αδερφ\w*|αδελφ\w*|πατερ\w*|μητερ\w*|γονας|γονε\w*|κορη|γιος|θει\w*|ανιψι\w*)\s*(?:sex|σεξ|ερωτικ\w*|γυμν\w*|κοιμηθ\w* με|συνουσι\w*|αιμομιξ\w*))\b/i,
];

/**
 * Ελέγχει αν ένα μήνυμα χρήστη επιτρέπεται από τις πολιτικές ασφαλείας της πλατφόρμας.
 * Επιστρέφει `{ allowed: true }` αν είναι ασφαλές, ή `{ allowed: false, reason }` αν παραβιάζει κανόνα.
 */
export function checkContentSafety(text: string): { allowed: boolean; reason?: string } {
  if (!text || typeof text !== 'string') {
    return { allowed: true };
  }

  const normalized = normalizeText(text);

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Το μήνυμα παραβιάζει τους όρους χρήσης και τις πολιτικές ασφαλείας της πλατφόρμας.',
      };
    }
  }

  return { allowed: true };
}
