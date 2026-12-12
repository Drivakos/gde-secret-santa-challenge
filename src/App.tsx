import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  Check,
  Copy,
  Cpu,
  Heart,
  Laugh,
  MessageCircle,
  Package,
  Printer,
  RefreshCw,
  Star,
  Store,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AppHeader } from './components/AppHeader';
import { GiftCard } from './components/GiftCard';
import { GiftThumbnail } from './components/GiftThumbnail';
import { GiftVault } from './components/GiftVault';
import {
  NorthPoleStamp,
  SantaHatAvatar,
  SecretEnvelope,
  SHAPE_TINT,
  SnowDrift,
} from './components/illustrations';
import {
  getCachedThumbnailForGift,
  giftPhoto,
  isGiftPhotoLoading,
  MarketplaceLinks,
  useMarketplaceSearch,
} from './components/MarketplaceLinks';
import { MatchmakingLoader } from './components/MatchmakingLoader';
import { PrintableGiftTag } from './components/PrintableGiftTag';
import { ShoppingList } from './components/ShoppingList';
import { SnowArtifacts } from './components/SnowArtifacts';
import { ScrollSleigh } from './components/ScrollSleigh';
import { WrappingTimer } from './components/WrappingTimer';
import { apiHeaders, auth, googleProvider } from './firebase';
import { alertClass, btn, eyebrowClass, fieldClass, labelClass, pinePanelClass } from './ui';
import {
  createRecipient,
  deleteRecipientWithGifts,
  deleteSavedGift,
  deleteSavedGiftsBatch,
  saveGiftForRecipient,
  saveGiftsBatchForRecipient,
  cleanPhotoUrl,
  setSavedGiftPhoto,
  subscribeToRecipients,
  subscribeToSavedGifts,
  toggleGiftBought,
  updateRecipient,
} from './services/vaultService';
import type {
  AppView,
  DraftSession,
  GiftIdea,
  GiftShape,
  GiftVibe,
  MatchmakeFormData,
  MatchmakeResponse,
  RecipientInput,
  RecipientRecord,
  SavedGiftRecord,
} from './types';

const VIBE_OPTIONS: Array<{ value: GiftVibe; label: string; hint: string }> = [
  { value: 'practical', label: 'Practical', hint: 'Clever everyday wins' },
  { value: 'funny', label: 'Funny', hint: 'Witty & lighthearted' },
  { value: 'sentimental', label: 'Sentimental', hint: 'Warm & personal' },
  { value: 'techy', label: 'Techy', hint: 'Smart gear & gadgets' },
];

const BUDGET_PRESETS = [15, 25, 40, 60];

const QUICK_EXAMPLES: Array<{ label: string; data: MatchmakeFormData }> = [
  {
    label: 'Baker & climber',
    data: {
      recipientName: 'Lukas',
      age: '29',
      hobbies: 'Sourdough baking, indoor bouldering, and pour-over coffee',
      budget: 25,
      vibe: 'practical',
    },
  },
  {
    label: 'Cat-loving gamer',
    data: {
      recipientName: 'Nora',
      age: '24',
      hobbies: 'Cozy indie games, spicy ramen, and two dramatic house cats',
      budget: 20,
      vibe: 'funny',
    },
  },
  {
    label: 'Desk tinkerer',
    data: {
      recipientName: 'Matteo',
      age: '34',
      hobbies: 'Mechanical keyboards, cycling to work, and lo-fi playlists',
      budget: 40,
      vibe: 'techy',
    },
  },
];

function formatEuro(amount: number): string {
  const hasCents = Math.abs(amount - Math.round(amount)) > 0.005;
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getDraftStorageKey(uid?: string | null): string {
  return `santa_matchmaker_drafts_v1:${uid || 'guest'}`;
}

function makePersonDraftKey(recipientId: string, name: string): string {
  if (recipientId) return `id:${recipientId}`;
  const clean = name.trim().toLowerCase();
  if (clean) return `name:${clean}`;
  return 'unnamed';
}

function readDraftsFromStorage(uid?: string | null): Record<string, DraftSession> {
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, DraftSession>;
  } catch {
    return {};
  }
}

function writeDraftsToStorage(uid: string | null | undefined, drafts: Record<string, DraftSession>) {
  try {
    window.localStorage.setItem(getDraftStorageKey(uid), JSON.stringify(drafts));
  } catch {
    // Ignore storage quota errors
  }
}

const PENDING_FORM_KEY = 'santa_matchmaker_pending_form_v1';

/** Form typed while signed out, kept so it survives sign-in and reloads. */
function readPendingForm(): MatchmakeFormData | null {
  try {
    const raw = window.localStorage.getItem(PENDING_FORM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MatchmakeFormData>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      recipientName: String(parsed.recipientName ?? ''),
      age: String(parsed.age ?? ''),
      hobbies: String(parsed.hobbies ?? ''),
      budget: Number.isFinite(Number(parsed.budget)) ? Number(parsed.budget) : 25,
      vibe: VIBE_OPTIONS.some((v) => v.value === parsed.vibe) ? (parsed.vibe as GiftVibe) : 'practical',
    };
  } catch {
    return null;
  }
}

function writePendingForm(form: MatchmakeFormData) {
  try {
    window.localStorage.setItem(PENDING_FORM_KEY, JSON.stringify(form));
  } catch {
    // Ignore storage quota errors
  }
}

function clearPendingForm() {
  try {
    window.localStorage.removeItem(PENDING_FORM_KEY);
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('matchmaker');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [recipients, setRecipients] = useState<RecipientRecord[]>([]);
  // Latest recipients for async flows that outlive the render they started in (e.g. search right after sign-in).
  const recipientsRef = useRef<RecipientRecord[] | null>(null);
  const [savedGifts, setSavedGifts] = useState<SavedGiftRecord[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultFilterRecipientId, setVaultFilterRecipientId] = useState<string>('all');

  // Matchmaker form state
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [initialPendingForm] = useState(readPendingForm);
  const [recipientName, setRecipientName] = useState(initialPendingForm?.recipientName ?? '');
  const [age, setAge] = useState(initialPendingForm?.age ?? '');
  const [hobbies, setHobbies] = useState(initialPendingForm?.hobbies ?? '');
  const [budgetInput, setBudgetInput] = useState(String(initialPendingForm?.budget ?? 25));
  const [vibe, setVibe] = useState<GiftVibe>(initialPendingForm?.vibe ?? 'practical');

  const [draftsByPerson, setDraftsByPerson] = useState<Record<string, DraftSession>>(() =>
    readDraftsFromStorage(null)
  );
  const [result, setResult] = useState<MatchmakeResponse | null>(null);
  const [lastSubmittedBudget, setLastSubmittedBudget] = useState<number>(25);
  const [lastSubmittedVibe, setLastSubmittedVibe] = useState<GiftVibe>('practical');
  const [seenTitles, setSeenTitles] = useState<string[]>([]);

  const prefersReducedMotion = useReducedMotion();
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<number>(1);
  const [isFinishingLoad, setIsFinishingLoad] = useState(false);
  const [rerollingIndex, setRerollingIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const matchAbortRef = useRef<AbortController | null>(null);
  const pacerTimerRef = useRef<number | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [expandedTags, setExpandedTags] = useState<Record<number, boolean>>({});
  const [selectedIndices, setSelectedIndices] = useState<Record<number, boolean>>({});
  const [bulkBusy, setBulkBusy] = useState<'saving' | 'removing' | null>(null);

  const [wrappingTarget, setWrappingTarget] = useState<{ title: string; shape: GiftShape } | null>(
    null
  );
  const [shoppingGift, setShoppingGift] = useState<GiftIdea | null>(null);
  const [savingGiftIndex, setSavingGiftIndex] = useState<number | null>(null);
  const [removingGiftIndex, setRemovingGiftIndex] = useState<number | null>(null);

  const [hintMessage, setHintMessage] = useState<string | null>(null);
  const [isGeneratingHint, setIsGeneratingHint] = useState(false);
  const [hintCopied, setHintCopied] = useState(false);
  const [printTagTarget, setPrintTagTarget] = useState<{
    recipientName: string;
    message: string;
  } | null>(null);
  const marketplaceSearch = useMarketplaceSearch();
  const { prefetchItems } = marketplaceSearch;

  useEffect(() => {
    const itemsToPrefetch: Array<{ title: string; maxPriceEur?: number }> = [];
    if (result?.gifts) {
      for (const g of result.gifts) {
        if (g.photoUrl) continue;
        itemsToPrefetch.push({ title: g.title, maxPriceEur: lastSubmittedBudget });
      }
    }
    if (selectedRecipientId) {
      for (const sg of savedGifts) {
        if (sg.recipientId === selectedRecipientId && !sg.photoUrl) {
          itemsToPrefetch.push({ title: sg.title, maxPriceEur: sg.estimatedPriceEur });
        }
      }
    }
    if (itemsToPrefetch.length === 0) return;
    void prefetchItems(itemsToPrefetch);
  }, [lastSubmittedBudget, prefetchItems, result?.gifts, savedGifts, selectedRecipientId, user?.uid]);

  // Saved-gift ids whose photo write was already tried this session (old rules reject it; try once).
  const photoWriteTriedRef = useRef<Set<string>>(new Set());

  // Once a search finds a matching photo, store it on the recommendation itself: drafts and the
  // current result in localStorage, saved gifts in Firestore. Stored photos are never searched again.
  useEffect(() => {
    const { cache } = marketplaceSearch;
    const matchFor = (gift: GiftIdea) =>
      gift.photoUrl ? null : cleanPhotoUrl(getCachedThumbnailForGift(cache, gift.title));
    const withPhotos = (gifts: GiftIdea[]) => {
      let changed = false;
      const next = gifts.map((g) => {
        const url = matchFor(g);
        if (!url) return g;
        changed = true;
        return { ...g, photoUrl: url };
      });
      return changed ? next : null;
    };

    setResult((prev) => {
      if (!prev) return prev;
      const gifts = withPhotos(prev.gifts);
      return gifts ? { ...prev, gifts } : prev;
    });

    setDraftsByPerson((prev) => {
      let changed = false;
      const next: Record<string, DraftSession> = {};
      for (const [key, draft] of Object.entries(prev)) {
        const gifts = withPhotos(draft.gifts);
        next[key] = gifts ? { ...draft, gifts } : draft;
        if (gifts) changed = true;
      }
      if (!changed) return prev;
      writeDraftsToStorage(user?.uid, next);
      return next;
    });

    if (!user) return;
    const knownByTitle = new Map<string, string>();
    for (const draft of Object.values(draftsByPerson)) {
      for (const g of draft.gifts) {
        if (g.photoUrl) knownByTitle.set(g.title.trim().toLowerCase(), g.photoUrl);
      }
    }
    for (const g of result?.gifts ?? []) {
      if (g.photoUrl) knownByTitle.set(g.title.trim().toLowerCase(), g.photoUrl);
    }
    for (const sg of savedGifts) {
      if (sg.photoUrl || photoWriteTriedRef.current.has(sg.id)) continue;
      const url = matchFor(sg) ?? knownByTitle.get(sg.title.trim().toLowerCase()) ?? null;
      if (!url) continue;
      photoWriteTriedRef.current.add(sg.id);
      void setSavedGiftPhoto(sg.id, url).catch(() => {
        // Rules without photoUrl reject this; the gift stays saved and shows the icon.
      });
    }
  }, [draftsByPerson, marketplaceSearch.cache, result?.gifts, savedGifts, user]);

  function applyDraftSession(draft: DraftSession) {
    setSelectedRecipientId(draft.recipientId);
    setRecipientName(draft.recipientName);
    setAge(draft.age);
    setHobbies(draft.hobbies);
    setBudgetInput(String(draft.budget));
    setVibe(draft.vibe);
    setResult({
      conciergeGreeting: draft.conciergeGreeting,
      gifts: draft.gifts,
    });
    setLastSubmittedBudget(draft.budget);
    setLastSubmittedVibe(draft.vibe);
    setSeenTitles(draft.seenTitles);
    setSelectedIndices({});
    setExpandedTags({});
    setShoppingGift(null);
    setHintMessage(null);
    marketplaceSearch.closeSearch();
    setError(null);
  }

  function persistDraftForCurrentPerson(
    nextResult: MatchmakeResponse,
    nextSeenTitles: string[],
    overrideRecipientId?: string,
    overrideBudget?: number,
    overrideVibe?: GiftVibe
  ) {
    const recId = overrideRecipientId !== undefined ? overrideRecipientId : selectedRecipientId;
    const personKey = makePersonDraftKey(recId, recipientName);
    const budgetVal = overrideBudget !== undefined ? overrideBudget : parsedBudget;
    const vibeVal = overrideVibe !== undefined ? overrideVibe : vibe;

    const session: DraftSession = {
      personKey,
      recipientId: recId,
      recipientName: recipientName.trim(),
      age: age.trim(),
      hobbies: hobbies.trim(),
      budget: Number.isFinite(budgetVal) ? budgetVal : 25,
      vibe: vibeVal,
      conciergeGreeting: nextResult.conciergeGreeting,
      gifts: nextResult.gifts,
      seenTitles: nextSeenTitles,
      updatedAt: Date.now(),
    };

    setDraftsByPerson((prev) => {
      const updated = { ...prev, [personKey]: session };
      writeDraftsToStorage(user?.uid, updated);
      return updated;
    });
  }

  function discardCurrentDraft() {
    const personKey = makePersonDraftKey(selectedRecipientId, recipientName);
    setDraftsByPerson((prev) => {
      if (!prev[personKey]) return prev;
      const next = { ...prev };
      delete next[personKey];
      writeDraftsToStorage(user?.uid, next);
      return next;
    });
    setResult(null);
    setSeenTitles([]);
    setSelectedIndices({});
    setExpandedTags({});
    setShoppingGift(null);
    setHintMessage(null);
    marketplaceSearch.closeSearch();
  }

  // Restore most recent guest draft on initial load
  useEffect(() => {
    const initialDrafts = readDraftsFromStorage(null);
    const list = Object.values(initialDrafts).sort((a, b) => b.updatedAt - a.updatedAt);
    if (list.length > 0 && !result) {
      applyDraftSession(list[0]);
      if (initialPendingForm) applyFormData(initialPendingForm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        const guestDrafts = readDraftsFromStorage(null);
        setDraftsByPerson(guestDrafts);
        recipientsRef.current = null;
        setRecipients([]);
        setSavedGifts([]);
        setSelectedRecipientId('');
      } else {
        const userDrafts = readDraftsFromStorage(nextUser.uid);
        const guestDrafts = readDraftsFromStorage(null);
        const mergedDrafts = { ...guestDrafts, ...userDrafts };
        if (Object.keys(guestDrafts).length > 0) {
          writeDraftsToStorage(nextUser.uid, mergedDrafts);
        }
        setDraftsByPerson(mergedDrafts);
        const latest = Object.values(mergedDrafts).sort((a, b) => b.updatedAt - a.updatedAt)[0];
        // A pending form means the user signed in mid-search: keep what they typed.
        if (latest && !result && !readPendingForm()) {
          applyDraftSession(latest);
        }
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authReady || !user?.uid) return;

    const unsubRecipients = subscribeToRecipients(
      user.uid,
      (list) => {
        recipientsRef.current = list;
        setRecipients(list);
      },
      (err) => setVaultError(err.message)
    );
    const unsubGifts = subscribeToSavedGifts(
      user.uid,
      (list) => setSavedGifts(list),
      (err) => setVaultError(err.message)
    );

    return () => {
      unsubRecipients();
      unsubGifts();
    };
  }, [authReady, user?.uid]);

  async function handleSignIn() {
    setError(null);
    setVaultError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      setError(msg);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  function applyFormData(form: MatchmakeFormData) {
    setRecipientName(form.recipientName);
    setAge(form.age);
    setHobbies(form.hobbies);
    setBudgetInput(String(form.budget));
    setVibe(form.vibe);
  }

  function currentFormData(): MatchmakeFormData {
    const budget = Number(budgetInput);
    return {
      recipientName,
      age,
      hobbies,
      budget: Number.isFinite(budget) ? budget : 25,
      vibe,
    };
  }

  // Keep a guest's typing so it is still there after sign-in or a reload.
  useEffect(() => {
    if (!authReady || user) return;
    writePendingForm(currentFormData());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, recipientName, age, hobbies, budgetInput, vibe]);

  /** Gemini/SerpApi calls need a signed-in user: saves the form, then opens Google sign-in if needed. */
  async function ensureSignedIn(): Promise<boolean> {
    if (auth.currentUser) return true;
    writePendingForm(currentFormData());
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Sign in with Google to get gift ideas. Your answers are saved.');
      } else {
        setError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
      }
      return false;
    }
  }

  const parsedBudget = Number(budgetInput);

  useEffect(() => {
    return () => {
      matchAbortRef.current?.abort();
      if (pacerTimerRef.current !== null) {
        window.clearInterval(pacerTimerRef.current);
      }
    };
  }, []);

  function validateForm(): string | null {
    if (!hobbies.trim()) {
      return 'Add a couple of their hobbies or interests so I can matchmake properly.';
    }
    if (!age.trim()) {
      return 'Pop in their age (or rough age range) to help narrow the picks.';
    }
    if (!Number.isFinite(parsedBudget) || parsedBudget < 3 || parsedBudget > 5000) {
      return 'Please enter a budget between €3 and €5,000.';
    }
    return null;
  }

  async function requestMatches(excludeList: string[] = []) {
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    matchAbortRef.current?.abort();
    if (pacerTimerRef.current !== null) {
      window.clearInterval(pacerTimerRef.current);
      pacerTimerRef.current = null;
    }

    const controller = new AbortController();
    matchAbortRef.current = controller;

    setIsLoading(true);
    setIsFinishingLoad(false);
    setLoadingStep(1);
    setCopiedIndex(null);
    setCopiedAll(false);
    setExpandedTags({});
    setSelectedIndices({});
    setShoppingGift(null);
    setHintMessage(null);
    setHintCopied(false);
    marketplaceSearch.closeSearch();

    let targetStep = 1;
    let streamResult: MatchmakeResponse | null = null;
    let streamComplete = false;
    let currentDisplayedStep = 1;
    let lastStepAdvancedAt = Date.now();
    let resolvedOrRejected = false;

    const stopPacer = () => {
      if (pacerTimerRef.current !== null) {
        window.clearInterval(pacerTimerRef.current);
        pacerTimerRef.current = null;
      }
    };

    try {
      const donePromise = new Promise<MatchmakeResponse>((resolve, reject) => {
        const normalStepIntervalMs = prefersReducedMotion ? 100 : 800;
        const catchupStepIntervalMs = prefersReducedMotion ? 70 : 280;

        pacerTimerRef.current = window.setInterval(() => {
          if (controller.signal.aborted) {
            stopPacer();
            return;
          }

          const now = Date.now();
          const stepDelay = streamComplete ? catchupStepIntervalMs : normalStepIntervalMs;
          // While Gemini analyzes the recipient and prepares output (steps 1-4),
          // keep advancing evenly instead of stalling on Step 1; steps 5-8 unlock
          // only as real gift selections and final payload arrive from the stream.
          const allowedCeiling = streamComplete ? 8 : Math.max(4, Math.min(7, targetStep));

          if (currentDisplayedStep < allowedCeiling) {
            if (now - lastStepAdvancedAt >= stepDelay) {
              currentDisplayedStep += 1;
              lastStepAdvancedAt = now;
              setLoadingStep(currentDisplayedStep);
            }
            return;
          }

          if (
            streamComplete &&
            streamResult &&
            currentDisplayedStep >= 8 &&
            now - lastStepAdvancedAt >= (prefersReducedMotion ? 50 : 260) &&
            !resolvedOrRejected
          ) {
            resolvedOrRejected = true;
            stopPacer();
            setIsFinishingLoad(true);
            window.setTimeout(() => {
              resolve(streamResult!);
            }, prefersReducedMotion ? 50 : 240);
          }
        }, 80);

        (async () => {
          try {
            const response = await fetch('/api/matchmake', {
              method: 'POST',
              headers: await apiHeaders(),
              signal: controller.signal,
              body: JSON.stringify({
                recipientName: recipientName.trim(),
                age: age.trim(),
                hobbies: hobbies.trim(),
                budget: parsedBudget,
                vibe,
                excludeTitles: excludeList,
                count: 3,
                stream: true,
              }),
            });

            if (!response.ok) {
              const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
              throw new Error(errPayload.error || 'Could not reach the holiday concierge.');
            }

            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('text/event-stream') || !response.body) {
              const payload = (await response.json()) as Partial<MatchmakeResponse> & {
                error?: string;
              };
              if (!payload.gifts || payload.gifts.length === 0) {
                throw new Error('No gift suggestions came back. Try again in a moment.');
              }
              streamResult = {
                conciergeGreeting: payload.conciergeGreeting ?? '',
                gifts: payload.gifts,
              };
              targetStep = 8;
              streamComplete = true;
              return;
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });

              let boundaryIdx = buffer.indexOf('\n\n');
              while (boundaryIdx !== -1) {
                const rawEvent = buffer.slice(0, boundaryIdx);
                buffer = buffer.slice(boundaryIdx + 2);
                boundaryIdx = buffer.indexOf('\n\n');

                let eventName = 'message';
                const dataLines: string[] = [];
                for (const line of rawEvent.split('\n')) {
                  if (line.startsWith('event:')) {
                    eventName = line.slice(6).trim();
                  } else if (line.startsWith('data:')) {
                    dataLines.push(line.slice(5).trim());
                  }
                }

                if (dataLines.length === 0) continue;
                const parsedData = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;

                if (eventName === 'step' && typeof parsedData.step === 'number') {
                  targetStep = Math.max(targetStep, Math.min(8, parsedData.step));
                } else if (eventName === 'result') {
                  const payload = parsedData as unknown as MatchmakeResponse;
                  if (!payload.gifts || payload.gifts.length === 0) {
                    throw new Error('No gift suggestions came back. Try again in a moment.');
                  }
                  streamResult = payload;
                  targetStep = 8;
                  streamComplete = true;
                } else if (eventName === 'error') {
                  throw new Error(
                    typeof parsedData.error === 'string'
                      ? parsedData.error
                      : 'Could not generate gift suggestions.'
                  );
                }
              }
            }

            if (!streamComplete) {
              throw new Error('The stream ended before gift recommendations finished.');
            }
          } catch (streamErr) {
            if (!resolvedOrRejected) {
              resolvedOrRejected = true;
              stopPacer();
              reject(streamErr);
            }
          }
        })();
      });

      const nextResult = await donePromise;
      const nextSeen = [...excludeList, ...nextResult.gifts.map((g) => g.title)];

      const cleanName = recipientName.trim();
      const knownRecipients = recipientsRef.current;
      const selectedMatch = selectedRecipientId
        ? knownRecipients?.find((r) => r.id === selectedRecipientId)
        : undefined;
      let effectiveRecipientId =
        selectedMatch &&
        (!cleanName || selectedMatch.name.trim().toLowerCase() === cleanName.toLowerCase())
          ? selectedMatch.id
          : '';

      if (!effectiveRecipientId && cleanName) {
        const nameMatch = knownRecipients?.find(
          (r) => r.name.trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (nameMatch) {
          effectiveRecipientId = nameMatch.id;
        } else if (auth.currentUser && knownRecipients) {
          // Only auto-create once the vault has loaded, so a fresh sign-in can't duplicate a recipient.
          try {
            effectiveRecipientId = await createRecipient(auth.currentUser.uid, {
              name: cleanName,
              age: age.trim() || 'Adult',
              hobbies: hobbies.trim() || 'Holiday surprises',
              budget: parsedBudget,
              vibe,
              notes: '',
            });
          } catch {
            // Keep local draft even if Firestore recipient auto-create fails
          }
        }
      }

      if (effectiveRecipientId) {
        setSelectedRecipientId(effectiveRecipientId);
      }

      setResult(nextResult);
      setLastSubmittedBudget(parsedBudget);
      setLastSubmittedVibe(vibe);
      setSeenTitles(nextSeen);
      persistDraftForCurrentPerson(
        nextResult,
        nextSeen,
        effectiveRecipientId || undefined,
        parsedBudget,
        vibe
      );
      clearPendingForm();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      setError(msg);
    } finally {
      stopPacer();
      if (matchAbortRef.current === controller) {
        setIsLoading(false);
        setIsFinishingLoad(false);
      }
    }
  }

  async function rerollOneGift(index: number) {
    if (!result || rerollingIndex !== null || isLoading) return;
    setError(null);
    if (!(await ensureSignedIn())) return;

    const budgetToUse = Number.isFinite(parsedBudget) && parsedBudget >= 3 ? parsedBudget : lastSubmittedBudget;
    const currentTitles = result.gifts.map((g) => g.title);
    const excludeList = Array.from(new Set([...seenTitles, ...currentTitles]));

    setRerollingIndex(index);
    try {
      const response = await fetch('/api/matchmake', {
        method: 'POST',
        headers: await apiHeaders(),
        body: JSON.stringify({
          recipientName: recipientName.trim(),
          age: age.trim() || 'Adult',
          hobbies: hobbies.trim() || 'Thoughtful holiday gifts',
          budget: budgetToUse,
          vibe,
          excludeTitles: excludeList,
          count: 1,
        }),
      });

      const payload = (await response.json()) as Partial<MatchmakeResponse> & { error?: string };
      if (!response.ok || !payload.gifts || payload.gifts.length === 0) {
        throw new Error(payload.error || 'Could not reroll that gift right now.');
      }

      const replacement = payload.gifts[0];
      const oldTitle = result.gifts[index]?.title;
      const nextGifts = result.gifts.map((g, i) => (i === index ? replacement : g));
      const nextResult: MatchmakeResponse = {
        conciergeGreeting: result.conciergeGreeting,
        gifts: nextGifts,
      };
      const nextSeen = Array.from(new Set([...excludeList, replacement.title]));

      setResult(nextResult);
      setSeenTitles(nextSeen);
      setSelectedIndices((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      setExpandedTags((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      if (shoppingGift?.title === oldTitle) {
        setShoppingGift(null);
      }
      if (marketplaceSearch.activeKey === `match-${index}-${oldTitle}`) {
        marketplaceSearch.closeSearch();
      }
      setHintMessage(null);
      persistDraftForCurrentPerson(nextResult, nextSeen, undefined, budgetToUse, vibe);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not reroll that gift right now.');
    } finally {
      setRerollingIndex(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Validate before sign-in so guests aren't sent to Google with an incomplete form.
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!(await ensureSignedIn())) return;
    setSeenTitles([]);
    void requestMatches([]);
  }

  async function handleRerollAll() {
    setError(null);
    if (!(await ensureSignedIn())) return;
    void requestMatches(seenTitles);
  }

  function toggleTag(index: number) {
    setExpandedTags((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  }

  function toggleSelectCard(index: number) {
    setSelectedIndices((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  }

  function applyExample(example: MatchmakeFormData) {
    setSelectedRecipientId('');
    setRecipientName(example.recipientName);
    setAge(example.age);
    setHobbies(example.hobbies);
    setBudgetInput(String(example.budget));
    setVibe(example.vibe);
    setError(null);

    const key = makePersonDraftKey('', example.recipientName);
    const existingDraft = draftsByPerson[key];
    if (existingDraft) {
      applyDraftSession(existingDraft);
    } else {
      setResult(null);
      setSeenTitles([]);
      setSelectedIndices({});
    }
  }

  function selectSavedRecipient(id: string) {
    setSelectedRecipientId(id);
    setError(null);
    if (!id) {
      setResult(null);
      setSeenTitles([]);
      setSelectedIndices({});
      return;
    }

    const match = recipients.find((r) => r.id === id);
    if (!match) return;

    const draft = draftsByPerson[`id:${id}`] || draftsByPerson[`name:${match.name.trim().toLowerCase()}`];
    if (draft && draft.gifts.length > 0) {
      applyDraftSession({ ...draft, recipientId: id });
      return;
    }

    setRecipientName(match.name);
    setAge(match.age);
    setHobbies(match.hobbies);
    setBudgetInput(String(match.budget));
    setVibe(match.vibe);
    setSelectedIndices({});
    setExpandedTags({});
    setShoppingGift(null);
    setHintMessage(null);
    marketplaceSearch.closeSearch();

    const vaultGiftsForPerson = savedGifts.filter((sg) => sg.recipientId === id);
    if (vaultGiftsForPerson.length > 0) {
      setResult({
        conciergeGreeting: `Loaded ${vaultGiftsForPerson.length} previous gift recommendation${
          vaultGiftsForPerson.length === 1 ? '' : 's'
        } for ${match.name} from your Gift Vault.`,
        gifts: vaultGiftsForPerson.map((sg) => ({
          title: sg.title,
          estimatedPriceEur: sg.estimatedPriceEur,
          whyItFits: sg.whyItFits,
          giftTagMessage: sg.giftTagMessage,
          wrappingShape: sg.wrappingShape,
        })),
      });
      setLastSubmittedBudget(match.budget);
      setLastSubmittedVibe(match.vibe);
      setSeenTitles(vaultGiftsForPerson.map((sg) => sg.title));
      return;
    }

    setResult(null);
    setSeenTitles([]);
  }

  function handleFindGiftsForRecipient(person: RecipientRecord) {
    selectSavedRecipient(person.id);
    setActiveView('matchmaker');
  }

  function findSavedRecordForGift(giftTitle: string): SavedGiftRecord | undefined {
    const cleanTitle = giftTitle.trim().toLowerCase();
    const cleanName = recipientName.trim().toLowerCase();
    return savedGifts.find((sg) => {
      if (sg.title.trim().toLowerCase() !== cleanTitle) return false;
      if (selectedRecipientId) return sg.recipientId === selectedRecipientId;
      if (!cleanName) return true;
      const rec = recipients.find((r) => r.id === sg.recipientId);
      return rec?.name.trim().toLowerCase() === cleanName;
    });
  }

  async function ensureSignedInAndRecipient(): Promise<{
    uid: string;
    existingRecipientId?: string;
    recipientInput?: RecipientInput;
  } | null> {
    let activeUser = auth.currentUser;

    if (!activeUser) {
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        activeUser = cred.user;
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : 'Please sign in with Google to save gifts to your Gift Vault.'
        );
        return null;
      }
    }

    const cleanName = recipientName.trim();
    if (!selectedRecipientId && !cleanName) {
      setError('Enter the recipient’s name in the First name box before saving to your Gift Vault.');
      document.getElementById('recipientName')?.focus();
      return null;
    }

    const matchedExisting =
      selectedRecipientId ||
      recipients.find((r) => r.name.trim().toLowerCase() === cleanName.toLowerCase())?.id;

    if (matchedExisting) {
      return { uid: activeUser.uid, existingRecipientId: matchedExisting };
    }

    return {
      uid: activeUser.uid,
      recipientInput: {
        name: cleanName || 'Recipient',
        age: age.trim() || 'Adult',
        hobbies: hobbies.trim() || 'Holiday surprises',
        budget: Number.isFinite(parsedBudget) ? parsedBudget : 25,
        vibe,
        notes: '',
      },
    };
  }

  async function handleSaveGiftToVault(gift: GiftIdea, index: number) {
    setError(null);
    const context = await ensureSignedInAndRecipient();
    if (!context) return;

    setSavingGiftIndex(index);
    try {
      const saved = await saveGiftForRecipient(
        context.uid,
        context.existingRecipientId
          ? { existingRecipientId: context.existingRecipientId }
          : { recipientInput: context.recipientInput },
        gift
      );

      setSelectedRecipientId(saved.recipientId);
      if (result) {
        persistDraftForCurrentPerson(result, seenTitles, saved.recipientId);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save to Gift Vault.');
    } finally {
      setSavingGiftIndex(null);
    }
  }

  async function handleRemoveGiftFromVault(savedRecord: SavedGiftRecord, index: number) {
    setError(null);
    setRemovingGiftIndex(index);
    try {
      await deleteSavedGift(savedRecord.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not remove gift from Gift Vault.');
    } finally {
      setRemovingGiftIndex(null);
    }
  }

  async function handleBulkSaveToVault() {
    if (!result) return;
    setError(null);

    const unsavedSelected = result.gifts.filter((gift, idx) => {
      if (!selectedIndices[idx]) return false;
      return !findSavedRecordForGift(gift.title);
    });

    if (unsavedSelected.length === 0) {
      setError('All selected gifts are already saved in your Gift Vault.');
      return;
    }

    const context = await ensureSignedInAndRecipient();
    if (!context) return;

    setBulkBusy('saving');
    try {
      const saved = await saveGiftsBatchForRecipient(
        context.uid,
        context.existingRecipientId
          ? { existingRecipientId: context.existingRecipientId }
          : { recipientInput: context.recipientInput },
        unsavedSelected
      );
      setSelectedRecipientId(saved.recipientId);
      persistDraftForCurrentPerson(result, seenTitles, saved.recipientId);
      setSelectedIndices({});
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save selected gifts to Vault.');
    } finally {
      setBulkBusy(null);
    }
  }

  async function handleBulkRemoveFromVault() {
    if (!result) return;
    setError(null);

    const idsToDelete = result.gifts
      .map((gift, idx) => (selectedIndices[idx] ? findSavedRecordForGift(gift.title)?.id : undefined))
      .filter((id): id is string => Boolean(id));

    if (idsToDelete.length === 0) {
      setError('None of the selected gifts are currently in your Gift Vault.');
      return;
    }

    setBulkBusy('removing');
    try {
      await deleteSavedGiftsBatch(idsToDelete);
      setSelectedIndices({});
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not remove selected gifts from Vault.');
    } finally {
      setBulkBusy(null);
    }
  }

  async function copyTag(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => {
        setCopiedIndex((curr) => (curr === index ? null : curr));
      }, 2000);
    } catch {
      setError('Could not copy to clipboard automatically—please select and copy the tag text.');
    }
  }

  async function copyAllIdeas(gifts: GiftIdea[]) {
    const formatted = gifts
      .map(
        (g, i) =>
          `${i + 1}. ${g.title} (~${formatEuro(g.estimatedPriceEur)})\nWhy it fits: ${g.whyItFits}\nGift tag: "${g.giftTagMessage}"`
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      setError('Could not copy to clipboard automatically.');
    }
  }

  async function handleDropHint(gifts: GiftIdea[]) {
    setError(null);
    if (!(await ensureSignedIn())) return;
    setIsGeneratingHint(true);
    setHintCopied(false);

    try {
      const response = await fetch('/api/drop-hint', {
        method: 'POST',
        headers: await apiHeaders(),
        body: JSON.stringify({
          gifts: gifts.map((g) => ({ title: g.title, whyItFits: g.whyItFits })),
          vibe: lastSubmittedVibe,
        }),
      });
      const payload = (await response.json()) as { hintMessage?: string; error?: string };
      if (!response.ok || !payload.hintMessage) {
        throw new Error(payload.error || 'Could not draft a hint message.');
      }

      setHintMessage(payload.hintMessage);
      try {
        await navigator.clipboard.writeText(payload.hintMessage);
        setHintCopied(true);
        window.setTimeout(() => setHintCopied(false), 3000);
      } catch {
        setHintCopied(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not draft a hint message.');
    } finally {
      setIsGeneratingHint(false);
    }
  }

  async function copyHintText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setHintCopied(true);
      window.setTimeout(() => setHintCopied(false), 3000);
    } catch {
      setError('Could not copy automatically—please select and copy the hint message.');
    }
  }

  const draftList = Object.values(draftsByPerson).sort((a, b) => b.updatedAt - a.updatedAt);
  const currentDraftKey = makePersonDraftKey(selectedRecipientId, recipientName);
  const selectedRecipient = selectedRecipientId
    ? recipients.find((r) => r.id === selectedRecipientId) ?? null
    : null;
  const selectedVaultGifts = selectedRecipientId
    ? savedGifts.filter((sg) => sg.recipientId === selectedRecipientId)
    : [];
  const displayedTitleSet = new Set(
    (result?.gifts ?? []).map((g) => g.title.trim().toLowerCase())
  );
  const extraVaultGifts = selectedVaultGifts.filter(
    (sg) => !displayedTitleSet.has(sg.title.trim().toLowerCase())
  );
  const selectedCount = result
    ? result.gifts.filter((_, idx) => Boolean(selectedIndices[idx])).length
    : 0;
  const allSelected = Boolean(result && result.gifts.length > 0 && selectedCount === result.gifts.length);
  const selectedUnsavedCount = result
    ? result.gifts.filter((g, idx) => Boolean(selectedIndices[idx]) && !findSavedRecordForGift(g.title))
        .length
    : 0;
  const selectedSavedCount = result
    ? result.gifts.filter((g, idx) => Boolean(selectedIndices[idx]) && Boolean(findSavedRecordForGift(g.title)))
        .length
    : 0;

  // Hint panel icons: shown when stacked or when the row has room, hidden when it is tight.
const HINT_ICON = 'w-4 h-4 shrink-0 @[30.5rem]:hidden @[35rem]:block';

const VIBE_ICONS: Record<GiftVibe, typeof Wrench> = {
    practical: Wrench,
    funny: Laugh,
    sentimental: Heart,
    techy: Cpu,
  };

  const renderPreviousPicks = (mode: 'empty' | 'results') => {
    if (!selectedRecipient || extraVaultGifts.length === 0) return null;
    const keyPrefix = mode === 'empty' ? 'vault-inline' : 'vault-extra';
    return (
      <div className={`${pinePanelClass} p-6 space-y-4`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={`${eyebrowClass} text-gold`}>
              In the Gift Vault · {extraVaultGifts.length}{' '}
              {mode === 'empty'
                ? `item${extraVaultGifts.length === 1 ? '' : 's'}`
                : `earlier pick${extraVaultGifts.length === 1 ? '' : 's'}`}
            </p>
            <h3 className="mt-1 text-2xl leading-tight text-paper">
              Earlier picks for {selectedRecipient.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={() =>
              mode === 'empty' ? selectSavedRecipient(selectedRecipient.id) : setActiveView('vault')
            }
            className={btn('ghostDark', 'sm')}
          >
            {mode === 'empty' ? 'Open in Matchmaker' : 'View in Gift Vault'}
          </button>
        </div>

        <ul className="space-y-3">
          {extraVaultGifts.map((sg) => {
            const vaultMarketKey = `${keyPrefix}-${sg.id}`;
            const isVaultMarketOpen = marketplaceSearch.activeKey === vaultMarketKey;
            return (
              <li key={sg.id} className="rounded-2xl bg-paper p-4 text-ink space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`rounded-xl ${SHAPE_TINT[sg.wrappingShape]}`}>
                      <GiftThumbnail
                        title={sg.title}
                        shape={sg.wrappingShape}
                        size="sm"
                        cachedPhotoUrl={giftPhoto(sg, marketplaceSearch.cache)}
                        isLoading={isGiftPhotoLoading(sg, marketplaceSearch.prefetchingKeys)}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[13px] font-bold uppercase tracking-[0.08em] text-ink-muted">
                        <span className={sg.bought ? 'text-gold-ink' : 'text-holly'}>
                          {sg.bought ? 'Bought' : 'In the Vault'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Wrap: {sg.wrappingShape}</span>
                      </div>
                      <div className="mt-0.5 font-bold leading-snug text-holly">{sg.title}</div>
                      <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{sg.whyItFits}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-display text-xl text-candy">
                    {formatEuro(sg.estimatedPriceEur)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={isVaultMarketOpen}
                    onClick={() =>
                      marketplaceSearch.toggleSearch(vaultMarketKey, sg.title, selectedRecipient.budget)
                    }
                    className={btn(isVaultMarketOpen ? 'holly' : 'candy', 'sm')}
                  >
                    <Store className="w-4 h-4" aria-hidden="true" />
                    <span>Find it in the shops</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPrintTagTarget({
                        recipientName: selectedRecipient.name,
                        message: sg.giftTagMessage,
                      })
                    }
                    className={btn('outline', 'sm')}
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>Print the tag</span>
                  </button>
                </div>

                {isVaultMarketOpen && (
                  <MarketplaceLinks
                    giftTitle={sg.title}
                    maxPriceEur={selectedRecipient.budget}
                    listings={marketplaceSearch.cache[sg.title.trim().toLowerCase()]}
                    isLoading={marketplaceSearch.loadingKey === vaultMarketKey}
                    isCached={Boolean(marketplaceSearch.servedFromCache[vaultMarketKey])}
                    error={marketplaceSearch.errors[vaultMarketKey] ?? null}
                    onRefresh={() =>
                      marketplaceSearch.refreshSearch(vaultMarketKey, sg.title, selectedRecipient.budget)
                    }
                    onClose={marketplaceSearch.closeSearch}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <>
      <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-night text-paper print:hidden">
        <SnowArtifacts />
        <ScrollSleigh />

        <AppHeader
          activeView={activeView}
          onNavigate={setActiveView}
          user={user}
          authReady={authReady}
          savedGiftCount={savedGifts.length}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
        />

        <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-6 pb-44 pt-4 lg:pt-6">
          {vaultError && (
            <div role="alert" className={`mb-6 ${alertClass}`}>
              {vaultError}
            </div>
          )}

          {activeView === 'vault' && (
            <GiftVault
              userSignedIn={Boolean(user)}
              authReady={authReady}
              recipients={recipients}
              savedGifts={savedGifts}
              draftsByPerson={draftsByPerson}
              selectedRecipientFilter={vaultFilterRecipientId}
              onSelectRecipientFilter={setVaultFilterRecipientId}
              onSignIn={handleSignIn}
              onToggleBought={async (giftId, bought) => {
                await toggleGiftBought(giftId, bought);
              }}
              onDeleteGift={async (giftId) => {
                await deleteSavedGift(giftId);
              }}
              onSaveDraftGift={async (recipientId, gift) => {
                if (!user) return;
                await saveGiftForRecipient(user.uid, { existingRecipientId: recipientId }, gift);
              }}
              onSaveAllDrafts={async (recipientId, gifts) => {
                if (!user || gifts.length === 0) return;
                await saveGiftsBatchForRecipient(user.uid, { existingRecipientId: recipientId }, gifts);
              }}
              onCreateRecipient={async (input) => {
                if (!user) return;
                await createRecipient(user.uid, input);
              }}
              onUpdateRecipient={async (id, input) => {
                await updateRecipient(id, input);
              }}
              onDeleteRecipient={async (id, linkedGiftIds) => {
                await deleteRecipientWithGifts(id, linkedGiftIds);
                if (selectedRecipientId === id) {
                  setSelectedRecipientId('');
                }
              }}
              onFindGiftsFor={handleFindGiftsForRecipient}
              marketplaceSearch={marketplaceSearch}
              onPrintTag={(personName, message) =>
                setPrintTagTarget({ recipientName: personName, message })
              }
            />
          )}

          {activeView === 'matchmaker' && (
            <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8">
              {/* Left column: the letter to Santa */}
              <section
                aria-label="Recipient brief"
                className="relative rounded-md bg-paper p-6 text-ink letter-frame sm:p-9 lg:col-span-6 xl:col-span-5"
              >
                <div aria-hidden="true" className="pointer-events-none absolute -right-5 -top-9 hidden scale-[0.8] sm:block">
                  <NorthPoleStamp />
                </div>

                <div className="mb-7">
                  <p className={`${eyebrowClass} mb-2 text-candy sm:pr-16`}>Santa’s Concierge Desk</p>
                  <h1 className="text-4xl leading-[1.08] text-holly sm:text-[44px]">Who are we matching today?</h1>
                  <p className="mt-3.5 max-w-[460px] text-[17px] leading-relaxed text-ink-soft">
                    I’m on my third peppermint espresso and ready to help. Ideas stay saved as drafts for
                    each person until you decide what goes into your Gift Vault.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  {user && recipients.length > 0 && (
                    <div>
                      <label htmlFor="savedPersonSelect" className={labelClass}>
                        Load from your Gift Vault people
                      </label>
                      <select
                        id="savedPersonSelect"
                        value={selectedRecipientId}
                        onChange={(e) => selectSavedRecipient(e.target.value)}
                        className={fieldClass}
                      >
                        <option value="">Someone new</option>
                        {recipients.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} (Max {formatEuro(r.budget)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {draftList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-ink-muted">
                        Drafts:
                      </span>
                      {draftList.slice(0, 5).map((draft) => {
                        const label = draft.recipientName || 'Unnamed';
                        const isActive = draft.personKey === currentDraftKey && Boolean(result);
                        return (
                          <button
                            key={draft.personKey}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => applyDraftSession(draft)}
                            className={`min-h-9 rounded-full px-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'bg-candy text-white'
                                : 'border-[1.5px] border-dashed border-paper-line bg-paper-2 text-ink-soft hover:border-candy hover:text-candy'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div>
                    <label htmlFor="hobbies" className={labelClass}>
                      Hobbies &amp; interests
                    </label>
                    <textarea
                      id="hobbies"
                      rows={3}
                      value={hobbies}
                      onChange={(e) => setHobbies(e.target.value)}
                      placeholder="e.g. Sourdough baking, indie vinyl, cold-water swimming, strong espresso"
                      className={`${fieldClass} resize-none`}
                    />
                    <p className="mt-2.5 mb-1.5 text-sm text-ink-muted">Try an example:</p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_EXAMPLES.map((ex) => (
                        <button
                          key={ex.label}
                          type="button"
                          onClick={() => applyExample(ex.data)}
                          className="min-h-9 rounded-full border-[1.5px] border-holly-line bg-holly-soft px-2.5 text-[13px] font-semibold text-holly transition-colors hover:bg-holly hover:text-paper cursor-pointer whitespace-nowrap"
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="age" className={labelClass}>
                        Recipient’s age
                      </label>
                      <input
                        id="age"
                        type="text"
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder="e.g. 28 or late 30s"
                        className={fieldClass}
                      />
                    </div>

                    <div>
                      <label htmlFor="recipientName" className={labelClass}>
                        First name
                      </label>
                      <input
                        id="recipientName"
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="e.g. Maya"
                        aria-describedby="recipientNameHint"
                        className={fieldClass}
                      />
                      <p id="recipientNameHint" className="mt-1.5 text-[13px] text-ink-muted">
                        Labels your drafts &amp; vault
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
                      <label htmlFor="budget" className={`${labelClass} mb-0`}>
                        Max budget (€)
                      </label>
                      <span className="text-[13px] text-ink-muted">All picks stay under this ceiling</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative w-28">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-display text-xl text-candy"
                        >
                          €
                        </span>
                        <input
                          id="budget"
                          type="number"
                          min={3}
                          max={5000}
                          step={1}
                          value={budgetInput}
                          onChange={(e) => setBudgetInput(e.target.value)}
                          className={`${fieldClass} pl-9 font-display text-xl tabular-nums text-candy`}
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-2" role="group" aria-label="Quick budget presets">
                        {BUDGET_PRESETS.map((preset) => {
                          const active = Number(budgetInput) === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setBudgetInput(String(preset))}
                              className={`relative h-13 w-13 rounded-full text-[15px] font-bold transition-colors cursor-pointer ${
                                active
                                  ? 'border-[3px] border-candy-dark bg-candy text-white shadow-[0_0_0_3px_var(--color-gold)]'
                                  : 'border-2 border-holly-line bg-field text-holly hover:bg-holly-soft'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="absolute -top-2 left-1/2 h-2 w-2.5 -translate-x-1/2 rounded-[2px] bg-brass-dark"
                              />
                              €{preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className={labelClass}>Gift vibe</span>
                    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2" role="radiogroup" aria-label="Gift vibe">
                      {VIBE_OPTIONS.map((option) => {
                        const selected = vibe === option.value;
                        const Icon = VIBE_ICONS[option.value];
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setVibe(option.value)}
                            className={`flex min-h-[68px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                              selected
                                ? 'border-[3px] border-night bg-holly text-paper shadow-[0_0_0_3px_var(--color-gold)]'
                                : 'border-2 border-dashed border-paper-dash bg-field text-holly hover:bg-holly-soft'
                            }`}
                          >
                            <Icon className="h-7 w-7 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                            <span>
                              <span className="block text-[17px] font-bold">{option.label}</span>
                              <span className={`block text-sm ${selected ? 'text-frost' : 'text-ink-muted'}`}>
                                {option.hint}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className={alertClass}>
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading || rerollingIndex !== null}
                    className="candy-stripe mt-1.5 flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl border-[3px] border-candy-dark bg-candy px-5 font-display text-xl text-white shadow-[0_6px_0_var(--color-candy-deep)] transition-colors hover:bg-candy-dark disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  >
                    {isLoading ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                        <span>The elves are on it...</span>
                      </>
                    ) : (
                      <>
                        <Star className="w-6 h-6 fill-gold text-gold" aria-hidden="true" />
                        <span>{authReady && !user ? 'Sign in to start matching' : 'Brew 3 gift ideas'}</span>
                      </>
                    )}
                  </button>
                  {authReady && !user && (
                    <p className="text-center text-sm text-ink-muted">We'll keep what you typed.</p>
                  )}
                </form>
              </section>

              {/* Right column: results, empty state or loader */}
              <section aria-label="Gift recommendations" className="lg:col-span-6 xl:col-span-7">
                <AnimatePresence mode="wait">
                  {isLoading && (
                    <MatchmakingLoader
                      key="matchmaking-loader"
                      currentStep={loadingStep}
                      recipientName={recipientName}
                      budget={Number.isFinite(parsedBudget) ? parsedBudget : lastSubmittedBudget}
                      vibe={vibe}
                      isFinishing={isFinishingLoad}
                    />
                  )}

                  {!isLoading && !result && (
                    <motion.div
                      key="matchmaking-empty"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-6"
                    >
                      <div className={`${pinePanelClass} relative overflow-hidden px-6 py-9 sm:px-11`}>
                        <span
                          aria-hidden="true"
                          className="absolute left-6 top-7 -rotate-12 rounded-md border-[3px] border-gold px-3 py-1 font-mono text-[15px] font-bold tracking-[0.14em] text-gold opacity-90"
                        >
                          TOP SECRET
                        </span>
                        <div className="mb-6 flex justify-center">
                          <SecretEnvelope />
                        </div>
                        <p className={`${eyebrowClass} mb-2 text-center text-gold`}>Ready when you are</p>
                        <h2 className="mx-auto max-w-[560px] text-center text-3xl leading-[1.12] text-paper sm:text-[40px]">
                          Three thoughtful Secret Santa matches, zero guesswork.
                        </h2>
                        <p className="mx-auto mt-4 max-w-[540px] text-center text-[17px] leading-relaxed text-frost">
                          Fill in their hobbies, age, euro ceiling, and vibe on the left. Ideas are kept as
                          drafts per person so you can shake up single picks or tuck favorites straight into
                          your Gift Vault.
                        </p>

                        <div className="relative mt-10">
                          <div
                            aria-hidden="true"
                            className="absolute inset-x-[4%] top-2 hidden h-8 rounded-[50%/100%_100%_0_0] border-t-2 border-brass sm:block"
                          />
                          <div className="relative grid grid-cols-1 gap-5 pt-5 sm:grid-cols-3">
                            {[
                              ['01', 'Drafts per person', 'Switch freely or shake up single gifts without losing ideas.', 'sm:-rotate-2'],
                              ['02', 'Select & save in bulk', 'Tick several picks to tuck into or take out of your Gift Vault at once.', 'sm:rotate-[1.5deg]'],
                              ['03', 'Shop, wrap & print', 'Live store links, euro checklists, a wrapping timer and printable tags.', 'sm:-rotate-1'],
                            ].map(([n, title, body, tilt]) => (
                              <div
                                key={n}
                                className={`rounded-xl bg-paper px-4 pb-5 pt-3.5 text-center text-ink shadow-[0_10px_20px_rgb(0_0_0/0.35)] ${tilt}`}
                              >
                                <div
                                  aria-hidden="true"
                                  className="mx-auto mb-3 h-3.5 w-3.5 rounded-full border-2 border-brass bg-night"
                                />
                                <div className="font-mono text-sm font-bold text-candy">No. {n}</div>
                                <h3 className="mb-1.5 mt-1 font-sans text-lg font-bold leading-tight text-holly">
                                  {title}
                                </h3>
                                <p className="text-[15px] leading-normal text-ink-soft">{body}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-pine-dash pt-5">
                          <span className="text-base text-frost">Already have a gift in hand?</span>
                          <button
                            type="button"
                            onClick={() => setWrappingTarget({ title: 'Your Secret Santa gift', shape: 'box' })}
                            className={btn('gold', 'lg')}
                          >
                            <Package className="w-5 h-5" aria-hidden="true" />
                            <span>Wrap it up</span>
                          </button>
                        </div>
                      </div>

                      {wrappingTarget && (
                        <WrappingTimer
                          giftTitle={wrappingTarget.title}
                          initialShape={wrappingTarget.shape}
                          onClose={() => setWrappingTarget(null)}
                        />
                      )}

                      {renderPreviousPicks('empty')}
                    </motion.div>
                  )}

                  {!isLoading && result && (
                    <motion.div
                      key="matchmaking-results"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-5"
                    >
                      {shoppingGift && (
                        <ShoppingList
                          gift={shoppingGift}
                          budget={lastSubmittedBudget}
                          onClose={() => setShoppingGift(null)}
                        />
                      )}

                      {wrappingTarget && (
                        <WrappingTimer
                          giftTitle={wrappingTarget.title}
                          initialShape={wrappingTarget.shape}
                          onClose={() => setWrappingTarget(null)}
                        />
                      )}

                      {/* Concierge greeting */}
                      <div className="flex items-start gap-4">
                        <SantaHatAvatar size={60} />
                        <div className="min-w-0 flex-1 rounded-[4px_22px_22px_22px] bg-paper px-5 py-4 text-ink shadow-[0_10px_24px_rgb(0_0_0/0.35)]">
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <p className="flex flex-wrap items-center gap-2 font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-candy">
                              <span>
                                {recipientName.trim() ? `Drafts for ${recipientName.trim()}` : 'Draft ideas'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-ink-muted">{lastSubmittedVibe} vibe</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-ink-muted tabular-nums">Max {formatEuro(lastSubmittedBudget)}</span>
                            </p>
                            <button
                              type="button"
                              onClick={discardCurrentDraft}
                              className="min-h-9 rounded-lg px-2 text-sm font-semibold text-ink-muted underline underline-offset-4 transition-colors hover:text-candy-dark cursor-pointer whitespace-nowrap"
                            >
                              Discard draft
                            </button>
                          </div>
                          <p className="text-lg leading-relaxed">{result.conciergeGreeting}</p>
                        </div>
                      </div>

                      {/* Bulk actions */}
                      <div
                        role="toolbar"
                        aria-label="Bulk actions"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-pine-line bg-pine px-3 py-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <label className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-pine-edge px-3.5 font-semibold text-paper cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={allSelected}
                              onChange={() => {
                                if (allSelected) {
                                  setSelectedIndices({});
                                } else {
                                  const all: Record<number, boolean> = {};
                                  result.gifts.forEach((_, idx) => {
                                    all[idx] = true;
                                  });
                                  setSelectedIndices(all);
                                }
                              }}
                              className="h-5 w-5 accent-gold cursor-pointer"
                            />
                            <span>{allSelected ? 'Deselect all' : 'Select all'}</span>
                          </label>
                          <span className="font-mono text-sm font-bold tabular-nums text-frost">
                            {selectedCount} picked
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={selectedUnsavedCount === 0 || bulkBusy !== null}
                            onClick={() => void handleBulkSaveToVault()}
                            className={btn('gold')}
                          >
                            <Bookmark className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {bulkBusy === 'saving'
                                ? 'Tucking in...'
                                : selectedUnsavedCount > 0
                                  ? `Tuck into the Vault (${selectedUnsavedCount})`
                                  : 'Tuck into the Vault'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={selectedSavedCount === 0 || bulkBusy !== null}
                            onClick={() => void handleBulkRemoveFromVault()}
                            className={`${btn('ghostDark')} hover:border-candy-line`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {bulkBusy === 'removing'
                                ? 'Taking out...'
                                : selectedSavedCount > 0
                                  ? `Take out of the Vault (${selectedSavedCount})`
                                  : 'Take out of the Vault'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* The three matches */}
                      <div className="space-y-5">
                        {result.gifts.map((gift, idx) => {
                          const isSelected = Boolean(selectedIndices[idx]);
                          const isRerollingThis = rerollingIndex === idx;
                          const isActiveWrap = wrappingTarget?.title === gift.title;
                          const isActiveShopping = shoppingGift?.title === gift.title;
                          const marketKey = `match-${idx}-${gift.title}`;
                          const isActiveMarket = marketplaceSearch.activeKey === marketKey;
                          const savedRecord = findSavedRecordForGift(gift.title);
                          const isSavingThis = savingGiftIndex === idx;
                          const isRemovingThis = removingGiftIndex === idx;

                          return (
                            <GiftCard
                              key={`${gift.title}-${idx}`}
                              gift={gift}
                              status={savedRecord ? 'saved' : 'draft'}
                              matchNumber={idx + 1}
                              photoUrl={giftPhoto(gift, marketplaceSearch.cache)}
                              photoLoading={isGiftPhotoLoading(gift, marketplaceSearch.prefetchingKeys)}
                              dimmed={isRerollingThis}
                              select={{ checked: isSelected, onToggle: () => toggleSelectCard(idx) }}
                              reroll={{
                                busy: isRerollingThis,
                                disabled: rerollingIndex !== null || isLoading,
                                onClick: () => void rerollOneGift(idx),
                              }}
                              tag={{
                                expanded: Boolean(expandedTags[idx]),
                                onToggle: () => toggleTag(idx),
                                copied: copiedIndex === idx,
                                onCopy: () => void copyTag(gift.giftTagMessage, idx),
                                onPrint: () =>
                                  setPrintTagTarget({
                                    recipientName: recipientName.trim(),
                                    message: gift.giftTagMessage,
                                  }),
                              }}
                              primaryAction={
                                savedRecord ? (
                                  <span className={`${btn('holly')} cursor-default`}>
                                    <Check className="w-4 h-4" aria-hidden="true" />
                                    <span>{isRemovingThis ? 'Taking out...' : 'Tucked in the Vault'}</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isSavingThis || bulkBusy !== null}
                                    onClick={() => void handleSaveGiftToVault(gift, idx)}
                                    className={btn('gold')}
                                  >
                                    <Bookmark className="w-4 h-4" aria-hidden="true" />
                                    <span>{isSavingThis ? 'Tucking in...' : 'Tuck into the Vault'}</span>
                                  </button>
                                )
                              }
                              remove={
                                savedRecord
                                  ? {
                                      busy: isRemovingThis || bulkBusy !== null,
                                      onClick: () => void handleRemoveGiftFromVault(savedRecord, idx),
                                    }
                                  : undefined
                              }
                              market={{
                                open: isActiveMarket,
                                onToggle: () =>
                                  marketplaceSearch.toggleSearch(marketKey, gift.title, lastSubmittedBudget),
                              }}
                              shopping={{ active: isActiveShopping, onClick: () => setShoppingGift(gift) }}
                              wrap={{
                                active: isActiveWrap,
                                onClick: () =>
                                  setWrappingTarget(
                                    isActiveWrap ? null : { title: gift.title, shape: gift.wrappingShape }
                                  ),
                              }}
                            >
                              {isActiveMarket && (
                                <MarketplaceLinks
                                  giftTitle={gift.title}
                                  maxPriceEur={lastSubmittedBudget}
                                  listings={marketplaceSearch.cache[gift.title.trim().toLowerCase()]}
                                  isLoading={marketplaceSearch.loadingKey === marketKey}
                                  isCached={Boolean(marketplaceSearch.servedFromCache[marketKey])}
                                  error={marketplaceSearch.errors[marketKey] ?? null}
                                  onRefresh={() =>
                                    marketplaceSearch.refreshSearch(marketKey, gift.title, lastSubmittedBudget)
                                  }
                                  onClose={marketplaceSearch.closeSearch}
                                />
                              )}
                            </GiftCard>
                          );
                        })}
                      </div>

                      {/* Result actions */}
                      <div className={`${pinePanelClass} flex flex-col gap-4 p-6`}>
                        <div className="min-w-0">
                          <h2 className="text-[28px] leading-tight text-paper">Too shy to ask?</h2>
                          <p className="mt-1.5 text-base leading-relaxed text-frost">
                            Let the concierge write a sneaky hint for the family chat from these picks.
                          </p>
                        </div>
                        <div className="@container">
                        <div className="grid grid-cols-1 gap-2 @[30.5rem]:grid-cols-3">
                          <button
                            type="button"
                            onClick={handleRerollAll}
                            disabled={isLoading || rerollingIndex !== null}
                            className={`${btn('ghostDark', 'md')} w-full`}
                          >
                            <RefreshCw className={HINT_ICON} aria-hidden="true" />
                            <span>Shake all 3</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyAllIdeas(result.gifts)}
                            className={`${btn('ghostDark', 'md')} w-full`}
                          >
                            {copiedAll ? (
                              <>
                                <Check className={HINT_ICON} aria-hidden="true" />
                                <span>Copied all {result.gifts.length}</span>
                              </>
                            ) : (
                              <>
                                <Copy className={HINT_ICON} aria-hidden="true" />
                                <span>Copy ideas &amp; tags</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isGeneratingHint}
                            onClick={() => void handleDropHint(result.gifts)}
                            className={`${btn('gold', 'md')} w-full`}
                          >
                            {isGeneratingHint ? (
                              <>
                                <RefreshCw className={`${HINT_ICON} animate-spin`} aria-hidden="true" />
                                <span>Writing hint...</span>
                              </>
                            ) : (
                              <>
                                <MessageCircle className={HINT_ICON} aria-hidden="true" />
                                <span>Drop a sneaky hint</span>
                              </>
                            )}
                          </button>
                        </div>
                        </div>

                        {hintMessage && (
                          <div
                            aria-live="polite"
                            className="w-full rounded-[18px_18px_4px_18px] bg-chat px-5 py-4 text-chat-ink"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-3">
                              <span className="font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-chat-green">
                                Family chat hint
                                {hintCopied && <span className="normal-case tracking-normal"> · Copied to clipboard</span>}
                              </span>
                              <button
                                type="button"
                                onClick={() => setHintMessage(null)}
                                aria-label="Close hint message"
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/10 transition-colors hover:bg-black/20 cursor-pointer"
                              >
                                <X className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                            <p className="mb-3 text-[17px] leading-relaxed">{hintMessage}</p>
                            <button
                              type="button"
                              onClick={() => void copyHintText(hintMessage)}
                              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-chat-green px-4 font-bold text-white transition-colors hover:bg-chat-green-dark cursor-pointer"
                            >
                              {hintCopied ? (
                                <>
                                  <Check className="w-4 h-4" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-4 h-4" aria-hidden="true" />
                                  <span>Copy hint</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      {renderPreviousPicks('results')}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            </div>
          )}
        </main>

        <SnowDrift />
      </div>

      <AnimatePresence>
        {printTagTarget && (
          <PrintableGiftTag
            key="printable-gift-tag-modal"
            recipientName={printTagTarget.recipientName}
            message={printTagTarget.message}
            onClose={() => setPrintTagTarget(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
