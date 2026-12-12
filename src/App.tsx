import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Copy,
  Gift,
  LogIn,
  LogOut,
  MessageCircle,
  Package,
  Printer,
  RefreshCw,
  ShoppingBag,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { GiftThumbnail } from './components/GiftThumbnail';
import { GiftVault } from './components/GiftVault';
import { HolidayCountdowns } from './components/HolidayCountdowns';
import {
  getCachedThumbnailForGift,
  MarketplaceLinks,
  useMarketplaceSearch,
} from './components/MarketplaceLinks';
import { MatchmakingLoader } from './components/MatchmakingLoader';
import { PrintableGiftTag } from './components/PrintableGiftTag';
import { ShoppingList } from './components/ShoppingList';
import { SnowArtifacts } from './components/SnowArtifacts';
import { WrappingTimer } from './components/WrappingTimer';
import { apiHeaders, auth, googleProvider } from './firebase';
import {
  createRecipient,
  deleteRecipientWithGifts,
  deleteSavedGift,
  deleteSavedGiftsBatch,
  saveGiftForRecipient,
  saveGiftsBatchForRecipient,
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
        itemsToPrefetch.push({ title: g.title, maxPriceEur: lastSubmittedBudget });
      }
    }
    if (selectedRecipientId) {
      for (const sg of savedGifts) {
        if (sg.recipientId === selectedRecipientId) {
          itemsToPrefetch.push({ title: sg.title, maxPriceEur: sg.estimatedPriceEur });
        }
      }
    }
    if (itemsToPrefetch.length === 0) return;
    void prefetchItems(itemsToPrefetch);
  }, [lastSubmittedBudget, prefetchItems, result?.gifts, savedGifts, selectedRecipientId, user?.uid]);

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

  return (
    <>
      <div className="min-h-screen bg-[#FAF8F5] text-[#16302B] flex flex-col relative print:hidden">
        <SnowArtifacts />

        <div className="relative z-20">
          <HolidayCountdowns />
        </div>

        {/* Clean 3-zone top bar */}
        <header className="relative z-10 border-b border-[#E6DFD5] bg-[#FAF8F5]/95">
          <div className="max-w-6xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sm:gap-8">
            {/* Zone 1: Brand wordmark */}
            <button
              type="button"
              onClick={() => setActiveView('matchmaker')}
              className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#16302B] whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
            >
              <Gift className="w-5 h-5 text-[#A61C24]" aria-hidden="true" />
              <span>Secret Santa Matchmaker</span>
            </button>

            {/* Zone 2: Navigation menu (Matchmaker & Gift Vault only) */}
            <nav aria-label="Primary navigation" className="flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveView('matchmaker')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'matchmaker'
                    ? 'border-[#A61C24] text-[#16302B] font-semibold'
                    : 'border-transparent text-[#5B6B65] hover:text-[#16302B]'
                }`}
              >
                Matchmaker
              </button>

              <button
                type="button"
                onClick={() => setActiveView('vault')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'vault'
                    ? 'border-[#A61C24] text-[#16302B] font-semibold'
                    : 'border-transparent text-[#5B6B65] hover:text-[#16302B]'
                }`}
              >
                {user ? `Gift Vault (${savedGifts.length})` : 'Gift Vault'}
              </button>
            </nav>

            {/* Zone 3: Auth action */}
            <div className="flex items-center gap-3 shrink-0">
              {!authReady ? null : user ? (
                <div className="flex items-center gap-2.5">
                  {user.photoURL && (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Account'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full border border-[#D9D1C5] object-cover"
                    />
                  )}
                  <span className="hidden md:inline text-xs font-medium text-[#4A5D57] max-w-[120px] truncate">
                    {user.displayName?.split(' ')[0] || user.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#16302B] border border-[#D9D1C5] rounded-lg bg-white hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16302B] hover:bg-[#1E4039] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign in</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-6 py-8 lg:py-10">
          {vaultError && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-[#E7B5B8] bg-[#FDF2F2] px-4 py-3 text-sm text-[#8B151C]"
            >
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
              onPrintTag={(personName, message) =>
                setPrintTagTarget({ recipientName: personName, message })
              }
            />
          )}

          {activeView === 'matchmaker' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left column: Concierge intake brief */}
              <section
                aria-label="Recipient brief"
                className="lg:col-span-5 bg-white border border-[#E6DFD5] rounded-2xl p-6 sm:p-7"
              >
                <div className="mb-6">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#A61C24] mb-2">
                    <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Holiday Concierge Desk</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#16302B] leading-tight">
                    Who are we matching today?
                  </h1>
                  <p className="mt-2 text-sm text-[#4A5D57] leading-relaxed">
                    I’m on my third peppermint espresso and ready to help. Ideas stay saved as
                    drafts for each person until you decide what goes into your Gift Vault.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  {/* Saved recipient quick selector */}
                  {user && recipients.length > 0 && (
                    <div>
                      <label
                        htmlFor="savedPersonSelect"
                        className="block text-sm font-medium text-[#16302B] mb-1.5"
                      >
                        Load from your Gift Vault people
                      </label>
                      <select
                        id="savedPersonSelect"
                        value={selectedRecipientId}
                        onChange={(e) => selectSavedRecipient(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3.5 py-2 text-sm text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none transition-colors"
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

                  {/* Per-person saved drafts quick resume */}
                  {draftList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5B6B65]">
                      <span>Drafts:</span>
                      {draftList.slice(0, 5).map((draft, idx) => {
                        const label = draft.recipientName || 'Unnamed';
                        const isActive = draft.personKey === currentDraftKey && Boolean(result);
                        return (
                          <React.Fragment key={draft.personKey}>
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <button
                              type="button"
                              onClick={() => applyDraftSession(draft)}
                              className={`underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'text-[#A61C24] font-semibold decoration-[#A61C24]'
                                  : 'text-[#16302B] decoration-[#CFC6B8] hover:text-[#A61C24] hover:decoration-[#A61C24]'
                              }`}
                            >
                              {label}
                            </button>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}

                  {/* Hobbies */}
                  <div>
                    <label
                      htmlFor="hobbies"
                      className="block text-sm font-medium text-[#16302B] mb-1.5"
                    >
                      Hobbies &amp; interests
                    </label>
                    <textarea
                      id="hobbies"
                      rows={3}
                      value={hobbies}
                      onChange={(e) => setHobbies(e.target.value)}
                      placeholder="e.g. Sourdough baking, indie vinyl, cold-water swimming, strong espresso"
                      className="w-full rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#16302B] placeholder:text-[#86928D] focus:bg-white focus:border-[#16302B] focus:outline-none transition-colors resize-none"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5B6B65]">
                      <span>Try an example:</span>
                      {QUICK_EXAMPLES.map((ex, idx) => (
                        <React.Fragment key={ex.label}>
                          {idx > 0 && <span aria-hidden="true">·</span>}
                          <button
                            type="button"
                            onClick={() => applyExample(ex.data)}
                            className="text-[#16302B] underline decoration-[#CFC6B8] underline-offset-4 hover:decoration-[#A61C24] hover:text-[#A61C24] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {ex.label}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* Age & Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="age"
                        className="block text-sm font-medium text-[#16302B] mb-1.5"
                      >
                        Recipient’s age
                      </label>
                      <input
                        id="age"
                        type="text"
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder="e.g. 28 or late 30s"
                        className="w-full min-h-[42px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3.5 py-2 text-sm text-[#16302B] placeholder:text-[#86928D] focus:bg-white focus:border-[#16302B] focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="recipientName"
                        className="block text-sm font-medium text-[#16302B] mb-1.5"
                      >
                        First name <span className="font-normal text-[#6C7A74]">(for drafts &amp; vault)</span>
                      </label>
                      <input
                        id="recipientName"
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="e.g. Maya"
                        className="w-full min-h-[42px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3.5 py-2 text-sm text-[#16302B] placeholder:text-[#86928D] focus:bg-white focus:border-[#16302B] focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  {/* Euro Budget */}
                  <div>
                    <div className="flex items-baseline justify-between mb-1.5">
                      <label
                        htmlFor="budget"
                        className="block text-sm font-medium text-[#16302B]"
                      >
                        Max budget (€)
                      </label>
                      <span className="text-xs text-[#5B6B65]">All picks stay under this ceiling</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-medium text-[#4A5D57]"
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
                          className="w-full min-h-[42px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] pl-8 pr-3.5 py-2 font-mono text-sm font-medium tabular-nums text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none transition-colors"
                        />
                      </div>

                      <div className="flex items-center gap-1.5" role="group" aria-label="Quick budget presets">
                        {BUDGET_PRESETS.map((preset) => {
                          const active = Number(budgetInput) === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setBudgetInput(String(preset))}
                              className={`min-h-[42px] px-2.5 rounded-lg font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                                active
                                  ? 'bg-[#16302B] text-white border-[#16302B]'
                                  : 'bg-[#FAF8F5] text-[#16302B] border-[#D9D1C5] hover:bg-[#EFEAE2]'
                              }`}
                            >
                              €{preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Vibe Selector */}
                  <div>
                    <span className="block text-sm font-medium text-[#16302B] mb-2">Gift vibe</span>
                    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Gift vibe">
                      {VIBE_OPTIONS.map((option) => {
                        const selected = vibe === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setVibe(option.value)}
                            className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24] ${
                              selected
                                ? 'bg-[#16302B] text-white border-[#16302B]'
                                : 'bg-[#FAF8F5] text-[#16302B] border-[#D9D1C5] hover:bg-[#EFEAE2]'
                            }`}
                          >
                            <div className="text-sm font-semibold whitespace-nowrap">
                              {option.label}
                            </div>
                            <div
                              className={`text-xs mt-0.5 ${
                                selected ? 'text-[#D6E2DF]' : 'text-[#5B6B65]'
                              }`}
                            >
                              {option.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Error banner */}
                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#E7B5B8] bg-[#FDF2F2] px-4 py-3 text-sm text-[#8B151C]"
                    >
                      {error}
                    </div>
                  )}

                  {/* Primary CTA */}
                  <button
                    type="submit"
                    disabled={isLoading || rerollingIndex !== null}
                    className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16302B]"
                  >
                    {isLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Brewing 3 gift ideas...</span>
                      </>
                    ) : authReady && !user ? (
                      <span>Sign in to find gift ideas</span>
                    ) : (
                      <span>Find 3 Gift Ideas</span>
                    )}
                  </button>
                  {authReady && !user && (
                    <p className="text-center text-xs text-[#16302B]/70">
                      We'll keep what you typed.
                    </p>
                  )}
                </form>
              </section>

              {/* Right column: Results / Empty / Loading */}
              <section aria-label="Gift recommendations" className="lg:col-span-7">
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
                      className="space-y-5"
                    >
                    <div className="bg-white border border-[#E6DFD5] rounded-2xl p-8 sm:p-10">
                      <p className="text-xs font-medium text-[#A61C24] mb-2">Ready when you are</p>
                      <h2 className="text-2xl font-semibold text-[#16302B]">
                        Three thoughtful Secret Santa matches, zero guesswork.
                      </h2>
                      <p className="mt-2.5 text-sm text-[#4A5D57] leading-relaxed max-w-xl">
                        Fill in their hobbies, age, euro ceiling, and vibe on the left. Ideas are kept
                        as drafts per person so you can reroll single picks or save favorites straight
                        to your Gift Vault.
                      </p>

                      <div className="mt-8 pt-6 border-t border-[#EEE8DF] grid grid-cols-1 sm:grid-cols-3 gap-6">
                        <div>
                          <div className="font-mono text-xs font-medium text-[#8A7F70]">01</div>
                          <h3 className="mt-1 text-base font-semibold text-[#16302B]">
                            Drafts per person
                          </h3>
                          <p className="mt-1 text-xs text-[#5B6B65] leading-relaxed">
                            Switch freely or reroll individual gifts without losing ideas.
                          </p>
                        </div>
                        <div>
                          <div className="font-mono text-xs font-medium text-[#8A7F70]">02</div>
                          <h3 className="mt-1 text-base font-semibold text-[#16302B]">
                            Select &amp; save in bulk
                          </h3>
                          <p className="mt-1 text-xs text-[#5B6B65] leading-relaxed">
                            Tick multiple picks to save to or remove from your Gift Vault at once.
                          </p>
                        </div>
                        <div>
                          <div className="font-mono text-xs font-medium text-[#8A7F70]">03</div>
                          <h3 className="mt-1 text-base font-semibold text-[#16302B]">
                            Shop, wrap &amp; print
                          </h3>
                          <p className="mt-1 text-xs text-[#5B6B65] leading-relaxed">
                            Live store links, euro checklists, wrapping timer, and printable tags.
                          </p>
                        </div>
                      </div>

                      <div className="mt-6 pt-5 border-t border-[#EEE8DF] flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-[#5B6B65]">Already have a gift in hand?</span>
                        <button
                          type="button"
                          onClick={() =>
                            setWrappingTarget({ title: 'Your Secret Santa gift', shape: 'box' })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Package className="w-3.5 h-3.5 text-[#A61C24]" aria-hidden="true" />
                          <span>Start Wrapping</span>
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

                    {selectedRecipient && extraVaultGifts.length > 0 && (
                      <div className="bg-white border border-[#E6DFD5] rounded-2xl p-6 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-[#A61C24]">
                              Saved in Gift Vault · {extraVaultGifts.length} item
                              {extraVaultGifts.length === 1 ? '' : 's'}
                            </div>
                            <h3 className="text-lg font-semibold text-[#16302B]">
                              Previous recommendations for {selectedRecipient.name}
                            </h3>
                          </div>

                          <button
                            type="button"
                            onClick={() => selectSavedRecipient(selectedRecipient.id)}
                            className="text-xs font-semibold text-[#16302B] underline underline-offset-4 decoration-[#CFC6B8] hover:text-[#A61C24] hover:decoration-[#A61C24] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Open in Matchmaker
                          </button>
                        </div>

                        <div className="divide-y divide-[#F0EAE0]">
                          {extraVaultGifts.map((sg) => {
                            const vaultMarketKey = `vault-inline-${sg.id}`;
                            const isVaultMarketOpen = marketplaceSearch.activeKey === vaultMarketKey;
                            return (
                              <div key={sg.id} className="py-3 first:pt-2 last:pb-0 space-y-2.5">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3 min-w-0">
                                    <GiftThumbnail
                                      title={sg.title}
                                      shape={sg.wrappingShape}
                                      size="sm"
                                      cachedPhotoUrl={getCachedThumbnailForGift(
                                        marketplaceSearch.cache,
                                        sg.title
                                      )}
                                      isLoading={Boolean(
                                        marketplaceSearch.prefetchingKeys[
                                          sg.title.trim().toLowerCase()
                                        ]
                                      )}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C7A74]">
                                        <span className="font-semibold text-[#16302B]">
                                          {sg.bought ? 'Bought' : 'In Vault'}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className="capitalize">{sg.wrappingShape} shape</span>
                                      </div>
                                      <div className="text-sm font-semibold text-[#16302B] leading-snug mt-0.5">
                                        {sg.title}
                                      </div>
                                      <p className="text-xs text-[#42554F] leading-relaxed mt-1">
                                        {sg.whyItFits}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="font-mono text-sm font-semibold tabular-nums text-[#16302B] shrink-0">
                                    {formatEuro(sg.estimatedPriceEur)}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      marketplaceSearch.toggleSearch(
                                        vaultMarketKey,
                                        sg.title,
                                        selectedRecipient.budget
                                      )
                                    }
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      isVaultMarketOpen
                                        ? 'bg-[#16302B] text-white'
                                        : 'border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-[#16302B]'
                                    }`}
                                  >
                                    <Store className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Where to Buy</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPrintTagTarget({
                                        recipientName: selectedRecipient.name,
                                        message: sg.giftTagMessage,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Print Tag</span>
                                  </button>
                                </div>

                                {isVaultMarketOpen && (
                                  <MarketplaceLinks
                                    giftTitle={sg.title}
                                    maxPriceEur={selectedRecipient.budget}
                                    listings={
                                      marketplaceSearch.cache[sg.title.trim().toLowerCase()]
                                    }
                                    isLoading={marketplaceSearch.loadingKey === vaultMarketKey}
                                    isCached={Boolean(
                                      marketplaceSearch.servedFromCache[vaultMarketKey]
                                    )}
                                    error={marketplaceSearch.errors[vaultMarketKey] ?? null}
                                    onRefresh={() =>
                                      marketplaceSearch.refreshSearch(
                                        vaultMarketKey,
                                        sg.title,
                                        selectedRecipient.budget
                                      )
                                    }
                                    onClose={marketplaceSearch.closeSearch}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    </motion.div>
                  )}

                  {!isLoading && result && (
                    <motion.div
                      key="matchmaking-results"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-4"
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

                    {/* Concierge Greeting & Draft Indicator */}
                    <div className="bg-white border border-[#E6DFD5] rounded-2xl px-6 py-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6B65] mb-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#A61C24]">
                            {recipientName.trim()
                              ? `Drafts for ${recipientName.trim()}`
                              : 'Draft ideas'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{lastSubmittedVibe} vibe</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Max {formatEuro(lastSubmittedBudget)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={discardCurrentDraft}
                          className="text-xs font-medium text-[#6C7A74] hover:text-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Discard draft
                        </button>
                      </div>
                      <p className="text-base text-[#16302B] leading-relaxed font-medium">
                        {result.conciergeGreeting}
                      </p>
                    </div>

                    {/* Multi-select Mass Action Bar */}
                    <div className="bg-white border border-[#E6DFD5] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#16302B] cursor-pointer select-none">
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
                            className="h-4 w-4 rounded border-[#CFC6B8] accent-[#16302B] cursor-pointer"
                          />
                          <span>{allSelected ? 'Deselect all' : 'Select all'}</span>
                        </label>

                        <span className="text-xs text-[#5B6B65] font-mono tabular-nums">
                          {selectedCount} selected
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={selectedUnsavedCount === 0 || bulkBusy !== null}
                          onClick={() => void handleBulkSaveToVault()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {bulkBusy === 'saving'
                              ? 'Saving...'
                              : selectedUnsavedCount > 0
                                ? `Save to Vault (${selectedUnsavedCount})`
                                : 'Save to Vault'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={selectedSavedCount === 0 || bulkBusy !== null}
                          onClick={() => void handleBulkRemoveFromVault()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#FDF2F2] hover:text-[#B91C1C] hover:border-[#E7B5B8] disabled:opacity-40 disabled:cursor-not-allowed text-[#16302B] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {bulkBusy === 'removing'
                              ? 'Removing...'
                              : selectedSavedCount > 0
                                ? `Remove from Vault (${selectedSavedCount})`
                                : 'Remove from Vault'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* 3 Gift Cards */}
                    <div className="space-y-4">
                      {result.gifts.map((gift, idx) => {
                        const isCopied = copiedIndex === idx;
                        const isSelected = Boolean(selectedIndices[idx]);
                        const isRerollingThis = rerollingIndex === idx;
                        const isActiveWrap = wrappingTarget?.title === gift.title;
                        const isActiveShopping = shoppingGift?.title === gift.title;
                        const marketKey = `match-${idx}-${gift.title}`;
                        const isActiveMarket = marketplaceSearch.activeKey === marketKey;
                        const savedRecord = findSavedRecordForGift(gift.title);
                        const isSaved = Boolean(savedRecord);
                        const isSavingThis = savingGiftIndex === idx;
                        const isRemovingThis = removingGiftIndex === idx;

                        return (
                          <article
                            key={`${gift.title}-${idx}`}
                            className={`bg-white border rounded-2xl p-6 transition-colors ${
                              isSelected
                                ? 'border-[#16302B] ring-1 ring-[#16302B]/15'
                                : 'border-[#E6DFD5] hover:shadow-sm'
                            } ${isRerollingThis ? 'opacity-70' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3.5 min-w-0">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${gift.title}`}
                                  checked={isSelected}
                                  onChange={() => toggleSelectCard(idx)}
                                  className="mt-1.5 h-4 w-4 rounded border-[#CFC6B8] accent-[#16302B] cursor-pointer shrink-0"
                                />

                                <GiftThumbnail
                                  title={gift.title}
                                  shape={gift.wrappingShape}
                                  cachedPhotoUrl={getCachedThumbnailForGift(
                                    marketplaceSearch.cache,
                                    gift.title
                                  )}
                                  isLoading={Boolean(
                                    marketplaceSearch.prefetchingKeys[gift.title.trim().toLowerCase()]
                                  )}
                                />

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C7A74] mb-1">
                                    <span className="font-mono font-medium">0{idx + 1}</span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        isSaved ? 'font-semibold text-[#16302B]' : 'text-[#A61C24]'
                                      }
                                    >
                                      {isSaved ? 'Saved in Vault' : 'Draft'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="capitalize">{gift.wrappingShape} shape</span>
                                  </div>
                                  <h2 className="text-lg sm:text-xl font-semibold text-[#16302B] leading-snug">
                                    {gift.title}
                                  </h2>
                                  <p className="mt-1.5 text-sm text-[#42554F] leading-relaxed">
                                    {gift.whyItFits}
                                  </p>
                                </div>
                              </div>

                              <div className="shrink-0 flex flex-col items-end gap-2">
                                <span className="font-mono text-lg font-semibold tabular-nums text-[#16302B]">
                                  ~{formatEuro(gift.estimatedPriceEur)}
                                </span>

                                <button
                                  type="button"
                                  disabled={rerollingIndex !== null || isLoading}
                                  onClick={() => void rerollOneGift(idx)}
                                  title="Reroll only this gift"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] disabled:opacity-50 text-xs font-medium text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 ${isRerollingThis ? 'animate-spin' : ''}`}
                                    aria-hidden="true"
                                  />
                                  <span>{isRerollingThis ? 'Rerolling...' : 'Reroll'}</span>
                                </button>
                              </div>
                            </div>

                            {/* Collapsible Gift Tag (collapsed by default) */}
                            <div className="mt-4 rounded-xl border border-dashed border-[#D2C9BC] bg-[#FAF8F5] px-4 py-3">
                              <div className="flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  aria-expanded={Boolean(expandedTags[idx])}
                                  onClick={() => toggleTag(idx)}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16302B] hover:text-[#A61C24] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {expandedTags[idx] ? (
                                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Gift-tag message</span>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPrintTagTarget({
                                        recipientName: recipientName.trim(),
                                        message: gift.giftTagMessage,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#16302B] bg-white border border-[#D9D1C5] hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24]"
                                  >
                                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Print Tag</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void copyTag(gift.giftTagMessage, idx)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#16302B] bg-white border border-[#D9D1C5] hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24]"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 text-[#16302B]" aria-hidden="true" />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Copy tag</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>

                              {expandedTags[idx] && (
                                <p className="mt-2.5 pt-2.5 border-t border-[#E6DFD5] font-display text-sm sm:text-[15px] italic text-[#16302B] leading-relaxed">
                                  “{gift.giftTagMessage}”
                                </p>
                              )}
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                              {isSaved && savedRecord ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16302B] text-white text-xs font-semibold whitespace-nowrap shrink-0">
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Saved in Vault</span>
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isRemovingThis || bulkBusy !== null}
                                    onClick={() => void handleRemoveGiftFromVault(savedRecord, idx)}
                                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#D9D1C5] bg-white hover:bg-[#FDF2F2] hover:text-[#B91C1C] hover:border-[#E7B5B8] text-xs font-medium text-[#5B6B65] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{isRemovingThis ? 'Removing...' : 'Remove'}</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSavingThis || bulkBusy !== null}
                                  onClick={() => void handleSaveGiftToVault(gift, idx)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{isSavingThis ? 'Saving...' : 'Save to Vault'}</span>
                                </button>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    marketplaceSearch.toggleSearch(
                                      marketKey,
                                      gift.title,
                                      lastSubmittedBudget
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24] ${
                                    isActiveMarket
                                      ? 'bg-[#16302B] text-white'
                                      : 'border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-[#16302B]'
                                  }`}
                                >
                                  <Store className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Where to Buy</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setShoppingGift(gift)}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24] ${
                                    isActiveShopping
                                      ? 'bg-[#16302B] text-white'
                                      : 'border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-[#16302B]'
                                  }`}
                                >
                                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Shopping List</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setWrappingTarget(
                                      isActiveWrap
                                        ? null
                                        : {
                                            title: gift.title,
                                            shape: gift.wrappingShape,
                                          }
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24] ${
                                    isActiveWrap
                                      ? 'bg-[#16302B] text-white'
                                      : 'border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-[#16302B]'
                                  }`}
                                >
                                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{isActiveWrap ? 'Hide Guide' : 'Start Wrapping'}</span>
                                </button>
                              </div>
                            </div>

                            {isActiveMarket && (
                              <MarketplaceLinks
                                giftTitle={gift.title}
                                maxPriceEur={lastSubmittedBudget}
                                listings={marketplaceSearch.cache[gift.title.trim().toLowerCase()]}
                                isLoading={marketplaceSearch.loadingKey === marketKey}
                                isCached={Boolean(marketplaceSearch.servedFromCache[marketKey])}
                                error={marketplaceSearch.errors[marketKey] ?? null}
                                onRefresh={() =>
                                  marketplaceSearch.refreshSearch(
                                    marketKey,
                                    gift.title,
                                    lastSubmittedBudget
                                  )
                                }
                                onClose={marketplaceSearch.closeSearch}
                              />
                            )}
                          </article>
                        );
                      })}
                    </div>

                    {/* Result Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleRerollAll}
                        disabled={isLoading || rerollingIndex !== null}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] disabled:opacity-60 text-sm font-medium text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24]"
                      >
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        <span>Reroll All 3</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isGeneratingHint}
                          onClick={() => void handleDropHint(result.gifts)}
                          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#16302B] hover:bg-[#1E4039] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24]"
                        >
                          {isGeneratingHint ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Writing hint...</span>
                            </>
                          ) : (
                            <>
                              <MessageCircle className="w-4 h-4" aria-hidden="true" />
                              <span>Drop a Hint</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void copyAllIdeas(result.gifts)}
                          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] text-sm font-medium text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A61C24]"
                        >
                          {copiedAll ? (
                            <>
                              <Check className="w-4 h-4" aria-hidden="true" />
                              <span>Copied all {result.gifts.length}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" aria-hidden="true" />
                              <span>Copy all ideas &amp; tags</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {selectedRecipient && extraVaultGifts.length > 0 && (
                      <div className="bg-white border border-[#E6DFD5] rounded-2xl p-6 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-[#A61C24]">
                              Saved in Gift Vault · {extraVaultGifts.length} earlier pick
                              {extraVaultGifts.length === 1 ? '' : 's'}
                            </div>
                            <h3 className="text-lg font-semibold text-[#16302B]">
                              Previous recommendations for {selectedRecipient.name}
                            </h3>
                          </div>

                          <button
                            type="button"
                            onClick={() => setActiveView('vault')}
                            className="text-xs font-semibold text-[#16302B] underline underline-offset-4 decoration-[#CFC6B8] hover:text-[#A61C24] hover:decoration-[#A61C24] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            View in Gift Vault
                          </button>
                        </div>

                        <div className="divide-y divide-[#F0EAE0]">
                          {extraVaultGifts.map((sg) => {
                            const vaultMarketKey = `vault-extra-${sg.id}`;
                            const isVaultMarketOpen = marketplaceSearch.activeKey === vaultMarketKey;
                            return (
                              <div key={sg.id} className="py-3 first:pt-2 last:pb-0 space-y-2.5">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3 min-w-0">
                                    <GiftThumbnail
                                      title={sg.title}
                                      shape={sg.wrappingShape}
                                      size="sm"
                                      cachedPhotoUrl={getCachedThumbnailForGift(
                                        marketplaceSearch.cache,
                                        sg.title
                                      )}
                                      isLoading={Boolean(
                                        marketplaceSearch.prefetchingKeys[
                                          sg.title.trim().toLowerCase()
                                        ]
                                      )}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C7A74]">
                                        <span className="font-semibold text-[#16302B]">
                                          {sg.bought ? 'Bought' : 'In Vault'}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className="capitalize">{sg.wrappingShape} shape</span>
                                      </div>
                                      <div className="text-sm font-semibold text-[#16302B] leading-snug mt-0.5">
                                        {sg.title}
                                      </div>
                                      <p className="text-xs text-[#42554F] leading-relaxed mt-1">
                                        {sg.whyItFits}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="font-mono text-sm font-semibold tabular-nums text-[#16302B] shrink-0">
                                    {formatEuro(sg.estimatedPriceEur)}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      marketplaceSearch.toggleSearch(
                                        vaultMarketKey,
                                        sg.title,
                                        selectedRecipient.budget
                                      )
                                    }
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      isVaultMarketOpen
                                        ? 'bg-[#16302B] text-white'
                                        : 'border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-[#16302B]'
                                    }`}
                                  >
                                    <Store className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Where to Buy</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPrintTagTarget({
                                        recipientName: selectedRecipient.name,
                                        message: sg.giftTagMessage,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Print Tag</span>
                                  </button>
                                </div>

                                {isVaultMarketOpen && (
                                  <MarketplaceLinks
                                    giftTitle={sg.title}
                                    maxPriceEur={selectedRecipient.budget}
                                    listings={
                                      marketplaceSearch.cache[sg.title.trim().toLowerCase()]
                                    }
                                    isLoading={marketplaceSearch.loadingKey === vaultMarketKey}
                                    isCached={Boolean(
                                      marketplaceSearch.servedFromCache[vaultMarketKey]
                                    )}
                                    error={marketplaceSearch.errors[vaultMarketKey] ?? null}
                                    onRefresh={() =>
                                      marketplaceSearch.refreshSearch(
                                        vaultMarketKey,
                                        sg.title,
                                        selectedRecipient.budget
                                      )
                                    }
                                    onClose={marketplaceSearch.closeSearch}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Family Group Chat Hint Preview */}
                    {hintMessage && (
                      <div
                        aria-live="polite"
                        className="bg-white border border-[#E6DFD5] rounded-2xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#16302B]">
                            <MessageCircle className="w-4 h-4 text-[#A61C24]" aria-hidden="true" />
                            <span>Family chat hint</span>
                            {hintCopied && (
                              <span className="font-normal text-[#4A5D57]">
                                · Copied to clipboard
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void copyHintText(hintMessage)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-medium text-[#16302B] transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {hintCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Copy hint</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setHintMessage(null)}
                              aria-label="Close hint message"
                              className="p-1 rounded-lg text-[#5B6B65] hover:text-[#16302B] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm text-[#16302B] leading-relaxed bg-[#FAF8F5] border border-dashed border-[#D2C9BC] rounded-xl p-3.5">
                          {hintMessage}
                        </p>
                      </div>
                    )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            </div>
          )}
        </main>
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
