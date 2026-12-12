export type GiftVibe = 'practical' | 'funny' | 'sentimental' | 'techy';

export type GiftShape = 'box' | 'bottle' | 'soft' | 'awkward';

export type AppView = 'matchmaker' | 'vault';

export interface GiftIdea {
  title: string;
  estimatedPriceEur: number;
  whyItFits: string;
  giftTagMessage: string;
  wrappingShape: GiftShape;
  /** Product photo matched from a shop search, stored so it never needs searching again (https only). */
  photoUrl?: string;
}

export interface MatchmakeResponse {
  conciergeGreeting: string;
  gifts: GiftIdea[];
}

export interface DraftSession {
  personKey: string;
  recipientId: string;
  recipientName: string;
  age: string;
  hobbies: string;
  budget: number;
  vibe: GiftVibe;
  conciergeGreeting: string;
  gifts: GiftIdea[];
  seenTitles: string[];
  updatedAt: number;
}

export interface MatchmakeFormData {
  recipientName: string;
  age: string;
  hobbies: string;
  budget: number;
  vibe: GiftVibe;
}

export interface RecipientInput {
  name: string;
  age: string;
  hobbies: string;
  budget: number;
  vibe: GiftVibe;
  notes: string;
}

export interface RecipientRecord extends RecipientInput {
  id: string;
  ownerId: string;
}

export interface SavedGiftRecord extends GiftIdea {
  id: string;
  ownerId: string;
  recipientId: string;
  bought: boolean;
}

export interface MarketplaceListing {
  title: string;
  source: string;
  url: string;
  priceText: string | null;
  extractedPrice: number | null;
  thumbnail: string | null;
  rating: number | null;
  reviews: number | null;
  delivery: string | null;
}

export interface GiftLinksResponse {
  query: string;
  engine: 'google_shopping' | 'google';
  listings: MarketplaceListing[];
}
