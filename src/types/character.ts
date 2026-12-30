export interface Character {
  id: string;
  name: string;
  role: string;           // π.χ. "Τραγουδίστρια καμπαρέ"
  tagline: string;        // Σύντομη πρόταση για την κάρτα
  category: string;       // π.χ. "Καμπαρέ", "Ρομαντικό", "Μυστήριο"
  avatar?: string;        // Προαιρετικό path, π.χ. "/avatars/marie.webp"
  accentColor: string;    // Χρώμα έμφασης (hex), π.χ. "#e11d48"
  openingMessage: string; // Πρώτο μήνυμα όταν ξεκινά η συνομιλία
  systemPrompt?: string;  // Προαιρετικό override αν θέλεις ειδικό prompt ανά χαρακτήρα
}