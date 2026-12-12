import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  GiftIdea,
  GiftShape,
  GiftVibe,
  RecipientInput,
  RecipientRecord,
  SavedGiftRecord,
} from '../types';

const ALLOWED_VIBES = new Set<GiftVibe>(['practical', 'funny', 'sentimental', 'techy']);
const ALLOWED_SHAPES = new Set<GiftShape>(['box', 'bottle', 'soft', 'awkward']);

/** A stored product photo link: https only, at most 2048 characters, else null. */
export function cleanPhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const url = raw.trim();
  if (url.length === 0 || url.length > 2048 || /\s/.test(url)) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampBudget(value: number): number {
  if (!Number.isFinite(value)) return 25;
  return Math.min(5000, Math.max(3, Math.round(value * 100) / 100));
}

function clampPrice(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 15;
  return Math.min(5000, Math.max(0.5, Math.round(value * 100) / 100));
}

function sanitizeRecipientInput(input: RecipientInput) {
  const name = clampString(input.name, 80);
  const age = clampString(input.age, 32);
  const hobbies = clampString(input.hobbies, 400);
  const notes = clampString(input.notes || '', 400);
  const budget = clampBudget(Number(input.budget));
  const vibe: GiftVibe = ALLOWED_VIBES.has(input.vibe) ? input.vibe : 'practical';

  if (!name || !age || !hobbies) {
    throw new Error('Name, age, and hobbies are required for a recipient profile.');
  }

  return { name, age, hobbies, notes, budget, vibe };
}

function sanitizeGiftIdea(gift: GiftIdea) {
  const title = clampString(gift.title, 160);
  const whyItFits = clampString(gift.whyItFits, 600);
  const giftTagMessage = clampString(gift.giftTagMessage, 400);
  const estimatedPriceEur = clampPrice(Number(gift.estimatedPriceEur));
  const wrappingShape: GiftShape = ALLOWED_SHAPES.has(gift.wrappingShape)
    ? gift.wrappingShape
    : 'box';

  if (!title || !whyItFits || !giftTagMessage) {
    throw new Error('Gift details are incomplete.');
  }

  return { title, estimatedPriceEur, whyItFits, giftTagMessage, wrappingShape };
}

export function subscribeToRecipients(
  uid: string,
  onData: (recipients: RecipientRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'recipients';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: RecipientRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? ''),
          age: String(data.age ?? ''),
          hobbies: String(data.hobbies ?? ''),
          budget: Number(data.budget ?? 25),
          vibe: (ALLOWED_VIBES.has(data.vibe) ? data.vibe : 'practical') as GiftVibe,
          notes: String(data.notes ?? ''),
        };
      });
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToSavedGifts(
  uid: string,
  onData: (gifts: SavedGiftRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'savedGifts';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedGiftRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          recipientId: String(data.recipientId ?? ''),
          title: String(data.title ?? ''),
          estimatedPriceEur: Number(data.estimatedPriceEur ?? 0),
          whyItFits: String(data.whyItFits ?? ''),
          giftTagMessage: String(data.giftTagMessage ?? ''),
          wrappingShape: (ALLOWED_SHAPES.has(data.wrappingShape)
            ? data.wrappingShape
            : 'box') as GiftShape,
          bought: Boolean(data.bought),
          photoUrl: cleanPhotoUrl(data.photoUrl) ?? undefined,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createRecipient(uid: string, input: RecipientInput): Promise<string> {
  const clean = sanitizeRecipientInput(input);
  const path = 'recipients';
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function updateRecipient(recipientId: string, input: RecipientInput): Promise<void> {
  const clean = sanitizeRecipientInput(input);
  const path = `recipients/${recipientId}`;
  try {
    await updateDoc(doc(db, 'recipients', recipientId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecipientWithGifts(
  recipientId: string,
  linkedGiftIds: string[]
): Promise<void> {
  const path = `recipients/${recipientId}`;
  try {
    const batch = writeBatch(db);
    for (const giftId of linkedGiftIds) {
      batch.delete(doc(db, 'savedGifts', giftId));
    }
    batch.delete(doc(db, 'recipients', recipientId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveGiftForRecipient(
  uid: string,
  options: { existingRecipientId?: string; recipientInput?: RecipientInput },
  gift: GiftIdea
): Promise<{ recipientId: string; giftId: string }> {
  const cleanGift = sanitizeGiftIdea(gift);

  if (options.existingRecipientId) {
    const giftRef = doc(collection(db, 'savedGifts'));
    const path = `savedGifts/${giftRef.id}`;
    try {
      await setDoc(giftRef, {
        ownerId: uid,
        recipientId: options.existingRecipientId,
        ...cleanGift,
        bought: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { recipientId: options.existingRecipientId, giftId: giftRef.id };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  if (!options.recipientInput) {
    throw new Error('Recipient details are required to save a gift.');
  }

  const cleanRecipient = sanitizeRecipientInput(options.recipientInput);
  const recipientRef = doc(collection(db, 'recipients'));
  const giftRef = doc(collection(db, 'savedGifts'));
  try {
    const batch = writeBatch(db);
    batch.set(recipientRef, {
      ownerId: uid,
      ...cleanRecipient,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(giftRef, {
      ownerId: uid,
      recipientId: recipientRef.id,
      ...cleanGift,
      bought: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { recipientId: recipientRef.id, giftId: giftRef.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `recipients/${recipientRef.id}`);
  }
}

export async function toggleGiftBought(giftId: string, bought: boolean): Promise<void> {
  const path = `savedGifts/${giftId}`;
  try {
    await updateDoc(doc(db, 'savedGifts', giftId), {
      bought,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Stores a product photo on a saved gift. A separate update from the create, so saving a gift
 * never depends on the photo rules being live; callers ignore a rejection.
 */
export async function setSavedGiftPhoto(giftId: string, photoUrl: string): Promise<void> {
  const clean = cleanPhotoUrl(photoUrl);
  if (!clean) return;
  await updateDoc(doc(db, 'savedGifts', giftId), {
    photoUrl: clean,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteSavedGift(giftId: string): Promise<void> {
  const path = `savedGifts/${giftId}`;
  try {
    await deleteDoc(doc(db, 'savedGifts', giftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveGiftsBatchForRecipient(
  uid: string,
  options: { existingRecipientId?: string; recipientInput?: RecipientInput },
  gifts: GiftIdea[]
): Promise<{ recipientId: string; giftIds: string[] }> {
  if (gifts.length === 0) {
    throw new Error('Select at least one gift to save.');
  }

  const cleanGifts = gifts.map((g) => sanitizeGiftIdea(g));
  const batch = writeBatch(db);
  let recipientId = options.existingRecipientId || '';

  if (!recipientId) {
    if (!options.recipientInput) {
      throw new Error('Recipient details are required to save gifts.');
    }
    const cleanRecipient = sanitizeRecipientInput(options.recipientInput);
    const recipientRef = doc(collection(db, 'recipients'));
    recipientId = recipientRef.id;
    batch.set(recipientRef, {
      ownerId: uid,
      ...cleanRecipient,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const giftIds: string[] = [];
  for (const cleanGift of cleanGifts) {
    const giftRef = doc(collection(db, 'savedGifts'));
    giftIds.push(giftRef.id);
    batch.set(giftRef, {
      ownerId: uid,
      recipientId,
      ...cleanGift,
      bought: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { recipientId, giftIds };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `recipients/${recipientId}`);
  }
}

export async function deleteSavedGiftsBatch(giftIds: string[]): Promise<void> {
  if (giftIds.length === 0) return;
  const batch = writeBatch(db);
  for (const giftId of giftIds) {
    batch.delete(doc(db, 'savedGifts', giftId));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `savedGifts/${giftIds[0]}`);
  }
}
