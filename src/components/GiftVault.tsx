import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Edit3,
  LogIn,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DraftSession,
  GiftIdea,
  GiftShape,
  GiftVibe,
  RecipientInput,
  RecipientRecord,
  SavedGiftRecord,
} from '../types';
import { alertClass, btn, eyebrowClass, fieldClass, labelClass, pinePanelClass } from '../ui';
import { GiftCard } from './GiftCard';
import { Stocking, VaultDial } from './illustrations';
import {
  getCachedThumbnailForGift,
  MarketplaceLinks,
  useMarketplaceSearch,
} from './MarketplaceLinks';
import { ShoppingList } from './ShoppingList';
import { WrappingTimer } from './WrappingTimer';

const VIBE_OPTIONS: Array<{ value: GiftVibe; label: string }> = [
  { value: 'practical', label: 'Practical' },
  { value: 'funny', label: 'Funny' },
  { value: 'sentimental', label: 'Sentimental' },
  { value: 'techy', label: 'Techy' },
];

const EMPTY_PERSON: RecipientInput = {
  name: '',
  age: '',
  hobbies: '',
  budget: 25,
  vibe: 'practical',
  notes: '',
};

function formatEuro(amount: number): string {
  const hasCents = Math.abs(amount - Math.round(amount)) > 0.005;
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

interface GiftVaultProps {
  userSignedIn: boolean;
  authReady: boolean;
  recipients: RecipientRecord[];
  savedGifts: SavedGiftRecord[];
  draftsByPerson: Record<string, DraftSession>;
  selectedRecipientFilter: string;
  onSelectRecipientFilter: (id: string) => void;
  onSignIn: () => Promise<void>;
  onToggleBought: (giftId: string, bought: boolean) => Promise<void>;
  onDeleteGift: (giftId: string) => Promise<void>;
  onSaveDraftGift: (recipientId: string, gift: GiftIdea) => Promise<void>;
  onSaveAllDrafts: (recipientId: string, gifts: GiftIdea[]) => Promise<void>;
  onCreateRecipient: (input: RecipientInput) => Promise<void>;
  onUpdateRecipient: (id: string, input: RecipientInput) => Promise<void>;
  onDeleteRecipient: (id: string, linkedGiftIds: string[]) => Promise<void>;
  onFindGiftsFor: (recipient: RecipientRecord) => void;
  onPrintTag: (recipientName: string, message: string) => void;
}

export function GiftVault({
  userSignedIn,
  authReady,
  recipients,
  savedGifts,
  draftsByPerson,
  selectedRecipientFilter,
  onSelectRecipientFilter,
  onSignIn,
  onToggleBought,
  onDeleteGift,
  onSaveDraftGift,
  onSaveAllDrafts,
  onCreateRecipient,
  onUpdateRecipient,
  onDeleteRecipient,
  onFindGiftsFor,
  onPrintTag,
}: GiftVaultProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'bought'>('all');
  const [expandedTags, setExpandedTags] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [wrappingTarget, setWrappingTarget] = useState<{ title: string; shape: GiftShape } | null>(
    null
  );
  const [shoppingGift, setShoppingGift] = useState<{ gift: GiftIdea & { id: string }; budget: number } | null>(
    null
  );
  const [busyGiftId, setBusyGiftId] = useState<string | null>(null);
  const [savingDraftKey, setSavingDraftKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const marketplaceSearch = useMarketplaceSearch();
  const { prefetchItems } = marketplaceSearch;

  // Fetch photos for exactly the gifts the current filters show (titles already cached cost nothing).
  useEffect(() => {
    const items: Array<{ title: string; maxPriceEur?: number }> = [];
    const people =
      selectedRecipientFilter === 'all'
        ? recipients
        : recipients.filter((r) => r.id === selectedRecipientFilter);
    for (const person of people) {
      const stored = savedGifts.filter((g) => g.recipientId === person.id);
      for (const g of stored) {
        if (statusFilter === 'bought' && !g.bought) continue;
        if (statusFilter === 'pending' && g.bought) continue;
        items.push({ title: g.title, maxPriceEur: person.budget });
      }
      if (stored.length > 0 || statusFilter === 'bought') continue;
      const draft =
        draftsByPerson[`id:${person.id}`] ||
        draftsByPerson[`name:${person.name.trim().toLowerCase()}`];
      for (const dg of draft?.gifts ?? []) {
        items.push({ title: dg.title, maxPriceEur: person.budget });
      }
    }
    if (items.length === 0) return;
    void prefetchItems(items);
  }, [draftsByPerson, prefetchItems, recipients, savedGifts, selectedRecipientFilter, statusFilter]);

  // Inline person add / edit state
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [addDraft, setAddDraft] = useState<RecipientInput>(EMPTY_PERSON);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<RecipientInput>(EMPTY_PERSON);
  const [confirmDeletePersonId, setConfirmDeletePersonId] = useState<string | null>(null);
  const [savingPerson, setSavingPerson] = useState(false);

  if (!authReady) {
    return (
      <div className={`${pinePanelClass} p-8 text-lg text-frost`}>Opening your Gift Vault...</div>
    );
  }

  if (!userSignedIn) {
    return (
      <div className={`${pinePanelClass} mx-auto max-w-xl px-8 py-10 text-center`}>
        <svg width="70" height="80" viewBox="0 0 70 80" aria-hidden="true" className="mx-auto">
          <rect x="8" y="34" width="54" height="40" rx="8" fill="var(--color-candy)" />
          <path d="M20 34V22a15 15 0 0130 0v12" fill="none" stroke="var(--color-brass)" strokeWidth="6" />
          <circle cx="35" cy="52" r="6" fill="var(--color-paper)" />
        </svg>
        <h1 className="mt-4 text-4xl text-paper">Your Gift Vault</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-frost">
          Sign in with Google to save everyone you’re buying for, keep their tailored gift ideas and gift
          tags, and mark gifts as bought when you come back.
        </p>
        <button type="button" onClick={() => void onSignIn()} className={`${btn('gold', 'lg')} mt-7`}>
          <LogIn className="w-5 h-5" aria-hidden="true" />
          <span>Sign in with Google</span>
        </button>
      </div>
    );
  }

  const totalBought = savedGifts.filter((g) => g.bought).length;
  const totalSpent = savedGifts
    .filter((g) => g.bought)
    .reduce((sum, g) => sum + g.estimatedPriceEur, 0);

  const visibleRecipients =
    selectedRecipientFilter === 'all'
      ? recipients
      : recipients.filter((r) => r.id === selectedRecipientFilter);

  async function handleToggleBought(gift: SavedGiftRecord) {
    setBusyGiftId(gift.id);
    setError(null);
    try {
      await onToggleBought(gift.id, !gift.bought);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update gift status.');
    } finally {
      setBusyGiftId(null);
    }
  }

  async function handleDeleteGift(giftId: string) {
    setBusyGiftId(giftId);
    setError(null);
    try {
      await onDeleteGift(giftId);
      if (shoppingGift?.gift.id === giftId) {
        setShoppingGift(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete gift.');
    } finally {
      setBusyGiftId(null);
    }
  }

  async function handleSaveDraftItem(recipientId: string, gift: GiftIdea, draftKey: string) {
    setSavingDraftKey(draftKey);
    setError(null);
    try {
      await onSaveDraftGift(recipientId, gift);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save draft gift to Vault.');
    } finally {
      setSavingDraftKey(null);
    }
  }

  async function handleSaveAllPersonDrafts(recipientId: string, gifts: GiftIdea[]) {
    setSavingDraftKey(`all-${recipientId}`);
    setError(null);
    try {
      await onSaveAllDrafts(recipientId, gifts);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save draft gifts to Vault.');
    } finally {
      setSavingDraftKey(null);
    }
  }

  async function handleAddPerson(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!addDraft.name.trim() || !addDraft.age.trim() || !addDraft.hobbies.trim()) {
      setError('Please enter a name, age, and hobbies.');
      return;
    }
    setSavingPerson(true);
    try {
      await onCreateRecipient(addDraft);
      setAddDraft(EMPTY_PERSON);
      setShowAddPerson(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save person.');
    } finally {
      setSavingPerson(false);
    }
  }

  function startEditingPerson(person: RecipientRecord) {
    setEditingPersonId(person.id);
    setConfirmDeletePersonId(null);
    setError(null);
    setEditDraft({
      name: person.name,
      age: person.age,
      hobbies: person.hobbies,
      budget: person.budget,
      vibe: person.vibe,
      notes: person.notes,
    });
  }

  async function handleEditPersonSubmit(e: React.FormEvent, id: string) {
    e.preventDefault();
    setError(null);
    if (!editDraft.name.trim() || !editDraft.age.trim() || !editDraft.hobbies.trim()) {
      setError('Name, age, and hobbies cannot be empty.');
      return;
    }
    setSavingPerson(true);
    try {
      await onUpdateRecipient(id, editDraft);
      setEditingPersonId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update person.');
    } finally {
      setSavingPerson(false);
    }
  }

  async function handleConfirmDeletePerson(id: string) {
    setSavingPerson(true);
    setError(null);
    try {
      const linkedGiftIds = savedGifts.filter((g) => g.recipientId === id).map((g) => g.id);
      await onDeleteRecipient(id, linkedGiftIds);
      setConfirmDeletePersonId(null);
      setEditingPersonId(null);
      if (selectedRecipientFilter === id) {
        onSelectRecipientFilter('all');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete person.');
    } finally {
      setSavingPerson(false);
    }
  }

  async function copyTag(giftId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(giftId);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === giftId ? null : curr));
      }, 2000);
    } catch {
      setError('Could not copy automatically.');
    }
  }

  return (
    <div className="space-y-7">
      {/* Header & summary */}
      <div className={`${pinePanelClass} flex flex-wrap items-center gap-x-10 gap-y-6 px-7 py-7 sm:px-9`}>
        <div className="hidden sm:block">
          <VaultDial size={112} />
        </div>
        <div className="min-w-0 flex-[1_1_300px]">
          <p className={`${eyebrowClass} mb-1.5 text-gold`}>Sealed under the tree</p>
          <h1 className="text-5xl leading-none text-paper sm:text-[56px]">Gift Vault</h1>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono font-bold tabular-nums text-frost">
            <span>{recipients.length} people</span>
            <span>{savedGifts.length} saved gifts</span>
            <span className="text-gold">{totalBought} bought</span>
            <span>{formatEuro(totalSpent)} spent</span>
          </p>
        </div>

        <div className="flex flex-[1_1_300px] flex-col gap-3">
          <div className="flex flex-wrap gap-2.5">
            {recipients.length > 0 && (
              <select
                aria-label="Filter by person"
                value={selectedRecipientFilter}
                onChange={(e) => onSelectRecipientFilter(e.target.value)}
                className={`${fieldClass} min-w-0 flex-[1_1_160px]`}
              >
                <option value="all">All people ({recipients.length})</option>
                {recipients.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              aria-expanded={showAddPerson}
              onClick={() => {
                setShowAddPerson((prev) => !prev);
                setError(null);
              }}
              className={`${btn('gold', 'md')} min-h-12`}
            >
              {showAddPerson ? (
                <>
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>Cancel</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add to the Nice List</span>
                </>
              )}
            </button>
          </div>

          <div
            role="group"
            aria-label="Filter by status"
            className="flex gap-1 rounded-2xl border-2 border-pine-line bg-night p-1"
          >
            {(['all', 'pending', 'bought'] as const).map((tab) => {
              const active = statusFilter === tab;
              const label = tab === 'all' ? 'All' : tab === 'pending' ? 'To buy' : 'Bought';
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(tab)}
                  className={`min-h-10 flex-1 rounded-xl font-bold transition-colors cursor-pointer ${
                    active ? 'bg-paper text-ink' : 'text-frost hover:text-paper'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className={alertClass}>
          {error}
        </div>
      )}

      {showAddPerson && (
        <form
          onSubmit={(e) => void handleAddPerson(e)}
          className="rounded-md bg-paper p-6 text-ink letter-frame sm:p-8"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-3xl text-holly">New Recipient</h2>
            <span
              aria-hidden="true"
              className="-rotate-[4deg] rounded-md border-2 border-candy px-2.5 py-0.5 font-mono text-sm font-bold text-candy"
            >
              NICE LIST
            </span>
          </div>
          <PersonFields idPrefix="vault-add" draft={addDraft} onChange={setAddDraft} />
          <div className="mt-5 flex justify-end">
            <button type="submit" disabled={savingPerson} className={btn('holly')}>
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{savingPerson ? 'Saving...' : 'Save Person'}</span>
            </button>
          </div>
        </form>
      )}

      {shoppingGift && (
        <ShoppingList
          gift={shoppingGift.gift}
          budget={shoppingGift.budget}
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

      {recipients.length === 0 ? (
        <div className="rounded-[26px] border-[3px] border-dashed border-pine-edge px-8 py-12 text-center">
          <svg width="90" height="80" viewBox="0 0 90 80" aria-hidden="true" className="mx-auto">
            <path
              d="M10 34h70v40H10zM4 22h82v14H4zM45 22v52"
              fill="none"
              stroke="var(--color-mint)"
              strokeWidth="3"
              strokeDasharray="6 5"
            />
          </svg>
          <p className="mt-4 font-display text-[28px] text-paper">Your Gift Vault is empty</p>
          <p className="mx-auto mt-2 max-w-md text-[17px] leading-relaxed text-frost">
            Brew gift ideas in the Matchmaker and click <strong>Tuck into the Vault</strong>, or click{' '}
            <strong>Add to the Nice List</strong> above.
          </p>
        </div>
      ) : (
        <div className="space-y-7">
          {visibleRecipients.map((person) => {
            const allStoredForPerson = savedGifts.filter((g) => g.recipientId === person.id);
            const personGifts = allStoredForPerson.filter((g) => {
              if (statusFilter === 'bought') return g.bought;
              if (statusFilter === 'pending') return !g.bought;
              return true;
            });
            const personDraft =
              allStoredForPerson.length === 0
                ? draftsByPerson[`id:${person.id}`] ||
                  draftsByPerson[`name:${person.name.trim().toLowerCase()}`]
                : undefined;
            const showPersonDrafts =
              allStoredForPerson.length === 0 &&
              Boolean(personDraft && personDraft.gifts.length > 0) &&
              statusFilter !== 'bought';
            const isEditingPerson = editingPersonId === person.id;
            const isConfirmingDelete = confirmDeletePersonId === person.id;

            return (
              <section
                key={person.id}
                aria-label={`Gifts for ${person.name}`}
                className="relative overflow-hidden rounded-[26px] bg-paper px-5 pb-6 pt-8 text-ink shadow-[0_24px_48px_rgb(0_0_0/0.4)] sm:px-7"
              >
                <div aria-hidden="true" className="candy-cane absolute inset-x-0 top-0 h-3.5" />

                {isEditingPerson ? (
                  <form
                    onSubmit={(e) => void handleEditPersonSubmit(e, person.id)}
                    className="space-y-4 border-b-2 border-dashed border-paper-line pb-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`${eyebrowClass} text-candy`}>Editing {person.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPersonId(null);
                          setConfirmDeletePersonId(null);
                        }}
                        aria-label="Cancel editing person"
                        className="flex h-10 w-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-paper-2 hover:text-ink cursor-pointer"
                      >
                        <X className="w-5 h-5" aria-hidden="true" />
                      </button>
                    </div>

                    <PersonFields idPrefix={`vault-edit-${person.id}`} draft={editDraft} onChange={setEditDraft} />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {isConfirmingDelete ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={savingPerson}
                            onClick={() => void handleConfirmDeletePerson(person.id)}
                            className={btn('candy')}
                          >
                            Confirm delete person &amp; gifts
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePersonId(null)}
                            className={btn('outline')}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePersonId(person.id)}
                          className={btn('danger')}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          <span>Delete person</span>
                        </button>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPersonId(null);
                            setConfirmDeletePersonId(null);
                          }}
                          className={btn('outline')}
                        >
                          Cancel
                        </button>
                        <button type="submit" disabled={savingPerson} className={btn('holly')}>
                          {savingPerson ? 'Saving...' : 'Save changes'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-dashed border-paper-line pb-5">
                    <div className="flex min-w-0 items-center gap-4">
                      <Stocking size={50} />
                      <div className="min-w-0">
                        <h2 className="text-4xl leading-tight text-holly">{person.name}</h2>
                        <p className="mt-1 flex flex-wrap gap-x-2 text-base text-ink-soft">
                          <span>Age {person.age}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{person.vibe} vibe</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Budget {formatEuro(person.budget)}</span>
                        </p>
                        <p className="mt-1 text-[15px] text-ink-muted">{person.hobbies}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => startEditingPerson(person)} className={btn('outline')}>
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                        <span>Edit person</span>
                      </button>
                      <button type="button" onClick={() => onFindGiftsFor(person)} className={btn('holly')}>
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        <span>Find gifts</span>
                      </button>
                    </div>
                  </div>
                )}

                {showPersonDrafts && personDraft ? (
                  <div className="mt-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`${eyebrowClass} text-candy`}>Draft ideas · Not in the Vault yet</p>
                      <button
                        type="button"
                        disabled={savingDraftKey !== null}
                        onClick={() => void handleSaveAllPersonDrafts(person.id, personDraft.gifts)}
                        className={btn('outlineCandy')}
                      >
                        <Bookmark className="w-4 h-4" aria-hidden="true" />
                        <span>{savingDraftKey === `all-${person.id}` ? 'Tucking in all...' : 'Tuck in all drafts'}</span>
                      </button>
                    </div>

                    {personDraft.gifts.map((draftGift, idx) => {
                      const draftKey = `draft-${person.id}-${idx}-${draftGift.title}`;
                      const isSavingThis = savingDraftKey === draftKey;
                      const isActiveMarket = marketplaceSearch.activeKey === draftKey;

                      return (
                        <GiftCard
                          key={draftKey}
                          gift={draftGift}
                          status="draft"
                          size="md"
                          photoUrl={getCachedThumbnailForGift(marketplaceSearch.cache, draftGift.title)}
                          photoLoading={Boolean(
                            marketplaceSearch.prefetchingKeys[draftGift.title.trim().toLowerCase()]
                          )}
                          tag={{
                            expanded: Boolean(expandedTags[draftKey]),
                            onToggle: () =>
                              setExpandedTags((prev) => ({ ...prev, [draftKey]: !prev[draftKey] })),
                            copied: copiedId === draftKey,
                            onCopy: () => void copyTag(draftKey, draftGift.giftTagMessage),
                            onPrint: () => onPrintTag(person.name, draftGift.giftTagMessage),
                          }}
                          primaryAction={
                            <button
                              type="button"
                              disabled={savingDraftKey !== null}
                              onClick={() => void handleSaveDraftItem(person.id, draftGift, draftKey)}
                              className={btn('gold', 'sm')}
                            >
                              <Bookmark className="w-4 h-4" aria-hidden="true" />
                              <span>{isSavingThis ? 'Tucking in...' : 'Tuck into the Vault'}</span>
                            </button>
                          }
                          market={{
                            open: isActiveMarket,
                            onToggle: () => marketplaceSearch.toggleSearch(draftKey, draftGift.title, person.budget),
                          }}
                          shopping={{
                            active: shoppingGift?.gift.id === draftKey,
                            onClick: () =>
                              setShoppingGift({ gift: { ...draftGift, id: draftKey }, budget: person.budget }),
                          }}
                          wrap={{
                            active: wrappingTarget?.title === draftGift.title,
                            onClick: () =>
                              setWrappingTarget({ title: draftGift.title, shape: draftGift.wrappingShape }),
                          }}
                        >
                          {isActiveMarket && (
                            <MarketplaceLinks
                              giftTitle={draftGift.title}
                              maxPriceEur={person.budget}
                              listings={marketplaceSearch.cache[draftGift.title.trim().toLowerCase()]}
                              isLoading={marketplaceSearch.loadingKey === draftKey}
                              isCached={Boolean(marketplaceSearch.servedFromCache[draftKey])}
                              error={marketplaceSearch.errors[draftKey] ?? null}
                              onRefresh={() =>
                                marketplaceSearch.refreshSearch(draftKey, draftGift.title, person.budget)
                              }
                              onClose={marketplaceSearch.closeSearch}
                            />
                          )}
                        </GiftCard>
                      );
                    })}
                  </div>
                ) : personGifts.length === 0 ? (
                  <p className="pt-5 text-base text-ink-muted">
                    {statusFilter === 'all'
                      ? `No saved gifts for ${person.name} yet.`
                      : `No ${statusFilter === 'bought' ? 'bought' : 'to-buy'} gifts for ${person.name}.`}
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    {personGifts.map((gift) => {
                      const isBusy = busyGiftId === gift.id;
                      const isActiveMarket = marketplaceSearch.activeKey === gift.id;

                      return (
                        <GiftCard
                          key={gift.id}
                          gift={gift}
                          status={gift.bought ? 'bought' : 'saved'}
                          size="md"
                          photoUrl={getCachedThumbnailForGift(marketplaceSearch.cache, gift.title)}
                          photoLoading={Boolean(
                            marketplaceSearch.prefetchingKeys[gift.title.trim().toLowerCase()]
                          )}
                          tag={{
                            expanded: Boolean(expandedTags[gift.id]),
                            onToggle: () =>
                              setExpandedTags((prev) => ({ ...prev, [gift.id]: !prev[gift.id] })),
                            copied: copiedId === gift.id,
                            onCopy: () => void copyTag(gift.id, gift.giftTagMessage),
                            onPrint: () => onPrintTag(person.name, gift.giftTagMessage),
                          }}
                          primaryAction={
                            <button
                              type="button"
                              aria-pressed={gift.bought}
                              disabled={isBusy}
                              onClick={() => void handleToggleBought(gift)}
                              className={btn(gift.bought ? 'holly' : 'outline', 'sm')}
                            >
                              <Check className="w-4 h-4" aria-hidden="true" />
                              <span>{gift.bought ? 'Bought' : 'Mark as bought'}</span>
                            </button>
                          }
                          market={{
                            open: isActiveMarket,
                            onToggle: () => marketplaceSearch.toggleSearch(gift.id, gift.title, person.budget),
                          }}
                          shopping={{
                            active: shoppingGift?.gift.id === gift.id,
                            onClick: () => setShoppingGift({ gift, budget: person.budget }),
                          }}
                          wrap={{
                            active: wrappingTarget?.title === gift.title,
                            onClick: () => setWrappingTarget({ title: gift.title, shape: gift.wrappingShape }),
                          }}
                          remove={{ busy: isBusy, onClick: () => void handleDeleteGift(gift.id) }}
                        >
                          {isActiveMarket && (
                            <MarketplaceLinks
                              giftTitle={gift.title}
                              maxPriceEur={person.budget}
                              listings={marketplaceSearch.cache[gift.title.trim().toLowerCase()]}
                              isLoading={marketplaceSearch.loadingKey === gift.id}
                              isCached={Boolean(marketplaceSearch.servedFromCache[gift.id])}
                              error={marketplaceSearch.errors[gift.id] ?? null}
                              onRefresh={() => marketplaceSearch.refreshSearch(gift.id, gift.title, person.budget)}
                              onClose={marketplaceSearch.closeSearch}
                            />
                          )}
                        </GiftCard>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PersonFields({
  idPrefix,
  draft,
  onChange,
}: {
  idPrefix: string;
  draft: RecipientInput;
  onChange: (next: RecipientInput) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-name`} className={labelClass}>
          Name
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          maxLength={80}
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
          placeholder="e.g. Clara"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-age`} className={labelClass}>
          Age
        </label>
        <input
          id={`${idPrefix}-age`}
          type="text"
          maxLength={32}
          value={draft.age}
          onChange={(e) => onChange({ ...draft, age: e.target.value })}
          placeholder="e.g. 31"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-budget`} className={labelClass}>
          Budget (€)
        </label>
        <input
          id={`${idPrefix}-budget`}
          type="number"
          min={3}
          max={5000}
          value={draft.budget}
          onChange={(e) => onChange({ ...draft, budget: Number(e.target.value) })}
          className={`${fieldClass} tabular-nums`}
        />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${idPrefix}-hobbies`} className={labelClass}>
          Hobbies &amp; interests
        </label>
        <input
          id={`${idPrefix}-hobbies`}
          type="text"
          maxLength={400}
          value={draft.hobbies}
          onChange={(e) => onChange({ ...draft, hobbies: e.target.value })}
          placeholder="e.g. Sourdough baking, bouldering, espresso"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-vibe`} className={labelClass}>
          Vibe
        </label>
        <select
          id={`${idPrefix}-vibe`}
          value={draft.vibe}
          onChange={(e) => onChange({ ...draft, vibe: e.target.value as GiftVibe })}
          className={fieldClass}
        >
          {VIBE_OPTIONS.map((v) => (
            <option key={v.value} value={v.value}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
