import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Lock,
  LogIn,
  Package,
  Plus,
  Printer,
  ShoppingBag,
  Sparkles,
  Store,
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
import { GiftThumbnail } from './GiftThumbnail';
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

  useEffect(() => {
    const items: Array<{ title: string; maxPriceEur?: number }> = [];
    for (const g of savedGifts.slice(0, 12)) {
      items.push({ title: g.title, maxPriceEur: g.estimatedPriceEur });
    }
    for (const person of recipients) {
      const hasStored = savedGifts.some((g) => g.recipientId === person.id);
      if (hasStored) continue;
      const draft =
        draftsByPerson[`id:${person.id}`] ||
        draftsByPerson[`name:${person.name.trim().toLowerCase()}`];
      if (draft?.gifts) {
        for (const dg of draft.gifts) {
          items.push({ title: dg.title, maxPriceEur: dg.estimatedPriceEur });
        }
      }
    }
    if (items.length === 0) return;
    void prefetchItems(items);
  }, [draftsByPerson, prefetchItems, recipients, savedGifts]);

  // Inline person add / edit state
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [addDraft, setAddDraft] = useState<RecipientInput>(EMPTY_PERSON);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<RecipientInput>(EMPTY_PERSON);
  const [confirmDeletePersonId, setConfirmDeletePersonId] = useState<string | null>(null);
  const [savingPerson, setSavingPerson] = useState(false);

  if (!authReady) {
    return (
      <div className="bg-white border border-[#E6DFD5] rounded-2xl p-8 text-sm text-[#5B6B65]">
        Opening your Gift Vault...
      </div>
    );
  }

  if (!userSignedIn) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-[#E6DFD5] rounded-2xl p-8 text-center">
        <Lock className="w-8 h-8 text-[#A61C24] mx-auto mb-3" aria-hidden="true" />
        <h1 className="text-2xl font-semibold text-[#16302B]">Your Gift Vault</h1>
        <p className="mt-2 text-sm text-[#4A5D57] leading-relaxed">
          Sign in with Google to save everyone you’re buying for, keep their tailored gift ideas and
          gift tags, and mark gifts as bought when you come back.
        </p>
        <button
          type="button"
          onClick={() => void onSignIn()}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogIn className="w-4 h-4" aria-hidden="true" />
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
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#16302B]">Gift Vault</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5B6B65]">
            <span className="font-mono tabular-nums">{recipients.length} people</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{savedGifts.length} saved gifts</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{totalBought} bought</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#16302B] font-medium">
              {formatEuro(totalSpent)} spent
            </span>
          </div>
        </div>

        {/* Filters & Add Person */}
        <div className="flex flex-wrap items-center gap-2.5">
          {recipients.length > 0 && (
            <select
              aria-label="Filter by person"
              value={selectedRecipientFilter}
              onChange={(e) => onSelectRecipientFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-[#D9D1C5] bg-white px-3 py-1.5 text-xs font-medium text-[#16302B] focus:border-[#16302B] focus:outline-none"
            >
              <option value="all">All people ({recipients.length})</option>
              {recipients.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}

          <div
            className="flex items-center gap-1 p-1 bg-[#EFEAE2] rounded-xl"
            role="group"
            aria-label="Filter by status"
          >
            {(['all', 'pending', 'bought'] as const).map((tab) => {
              const active = statusFilter === tab;
              const label = tab === 'all' ? 'All' : tab === 'pending' ? 'To buy' : 'Bought';
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#16302B] shadow-xs'
                      : 'text-[#5B6B65] hover:text-[#16302B]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddPerson((prev) => !prev);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAddPerson ? (
              <>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancel</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add person</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#E7B5B8] bg-[#FDF2F2] px-4 py-3 text-sm text-[#8B151C]"
        >
          {error}
        </div>
      )}

      {showAddPerson && (
        <form
          onSubmit={(e) => void handleAddPerson(e)}
          className="bg-white border border-[#E6DFD5] rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#16302B]">New Recipient</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="vault-add-name" className="block text-xs font-medium text-[#16302B] mb-1">
                Name
              </label>
              <input
                id="vault-add-name"
                type="text"
                maxLength={80}
                value={addDraft.name}
                onChange={(e) => setAddDraft({ ...addDraft, name: e.target.value })}
                placeholder="e.g. Clara"
                className="w-full min-h-[38px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="vault-add-age" className="block text-xs font-medium text-[#16302B] mb-1">
                Age
              </label>
              <input
                id="vault-add-age"
                type="text"
                maxLength={32}
                value={addDraft.age}
                onChange={(e) => setAddDraft({ ...addDraft, age: e.target.value })}
                placeholder="e.g. 31"
                className="w-full min-h-[38px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="vault-add-budget" className="block text-xs font-medium text-[#16302B] mb-1">
                Budget (€)
              </label>
              <input
                id="vault-add-budget"
                type="number"
                min={3}
                max={5000}
                value={addDraft.budget}
                onChange={(e) => setAddDraft({ ...addDraft, budget: Number(e.target.value) })}
                className="w-full min-h-[38px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 font-mono text-sm tabular-nums text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="vault-add-hobbies" className="block text-xs font-medium text-[#16302B] mb-1">
                Hobbies &amp; interests
              </label>
              <input
                id="vault-add-hobbies"
                type="text"
                maxLength={400}
                value={addDraft.hobbies}
                onChange={(e) => setAddDraft({ ...addDraft, hobbies: e.target.value })}
                placeholder="e.g. Sourdough baking, bouldering, espresso"
                className="w-full min-h-[38px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="vault-add-vibe" className="block text-xs font-medium text-[#16302B] mb-1">
                Vibe
              </label>
              <select
                id="vault-add-vibe"
                value={addDraft.vibe}
                onChange={(e) => setAddDraft({ ...addDraft, vibe: e.target.value as GiftVibe })}
                className="w-full min-h-[38px] rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none"
              >
                {VIBE_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPerson}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16302B] hover:bg-[#1E4039] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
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
        <div className="bg-white border border-[#E6DFD5] rounded-2xl p-8 text-center">
          <p className="text-base font-medium text-[#16302B]">Your Gift Vault is empty</p>
          <p className="mt-1.5 text-sm text-[#5B6B65]">
            Generate gift ideas in the Matchmaker and click <strong>Save to Vault</strong>, or click{' '}
            <strong>Add person</strong> above.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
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
                className="bg-white border border-[#E6DFD5] rounded-2xl p-6"
              >
                {isEditingPerson ? (
                  <form
                    onSubmit={(e) => void handleEditPersonSubmit(e, person.id)}
                    className="pb-4 border-b border-[#EFEAE2] space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#A61C24]">
                        Editing {person.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPersonId(null);
                          setConfirmDeletePersonId(null);
                        }}
                        aria-label="Cancel editing person"
                        className="p-1 rounded text-[#5B6B65] hover:text-[#16302B] cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="col-span-2">
                        <label className="block text-xs font-medium text-[#16302B] mb-1">
                          Name
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={editDraft.name}
                          onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                          className="w-full min-h-[38px] rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#16302B] mb-1">
                          Age
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={editDraft.age}
                          onChange={(e) => setEditDraft({ ...editDraft, age: e.target.value })}
                          className="w-full min-h-[38px] rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#16302B] mb-1">
                          Budget (€)
                        </label>
                        <input
                          type="number"
                          min={3}
                          max={5000}
                          value={editDraft.budget}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, budget: Number(e.target.value) })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 font-mono text-sm tabular-nums text-[#16302B]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#16302B] mb-1">
                          Hobbies &amp; interests
                        </label>
                        <input
                          type="text"
                          maxLength={400}
                          value={editDraft.hobbies}
                          onChange={(e) => setEditDraft({ ...editDraft, hobbies: e.target.value })}
                          className="w-full min-h-[38px] rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#16302B] mb-1">
                          Vibe
                        </label>
                        <select
                          value={editDraft.vibe}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, vibe: e.target.value as GiftVibe })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] px-3 py-1.5 text-sm text-[#16302B]"
                        >
                          {VIBE_OPTIONS.map((v) => (
                            <option key={v.value} value={v.value}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={savingPerson}
                            onClick={() => void handleConfirmDeletePerson(person.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirm delete person &amp; gifts
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePersonId(null)}
                            className="px-2 py-1.5 text-xs text-[#5B6B65] hover:text-[#16302B] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePersonId(person.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#B91C1C] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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
                          className="px-3 py-1.5 rounded-lg border border-[#D9D1C5] text-xs font-medium text-[#16302B] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingPerson}
                          className="px-3.5 py-1.5 rounded-lg bg-[#16302B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {savingPerson ? 'Saving...' : 'Save changes'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EFEAE2]">
                    <div>
                      <h2 className="text-xl font-semibold text-[#16302B]">{person.name}</h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5B6B65]">
                        <span>Age {person.age}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{person.vibe} vibe</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Budget {formatEuro(person.budget)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#6C7A74]">{person.hobbies}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditingPerson(person)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-medium text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit person</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onFindGiftsFor(person)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Find gifts</span>
                      </button>
                    </div>
                  </div>
                )}

                {showPersonDrafts && personDraft ? (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                      <div className="text-xs font-medium text-[#A61C24]">
                        Draft ideas · Not saved to Vault yet
                      </div>
                      <button
                        type="button"
                        disabled={savingDraftKey !== null}
                        onClick={() => void handleSaveAllPersonDrafts(person.id, personDraft.gifts)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#A61C24] hover:bg-[#8E161D] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {savingDraftKey === `all-${person.id}`
                            ? 'Saving all...'
                            : 'Save all drafts'}
                        </span>
                      </button>
                    </div>

                    <div className="divide-y divide-[#F0EAE0]">
                      {personDraft.gifts.map((draftGift, idx) => {
                        const draftKey = `draft-${person.id}-${idx}-${draftGift.title}`;
                        const isExpanded = Boolean(expandedTags[draftKey]);
                        const isCopied = copiedId === draftKey;
                        const isSavingThis = savingDraftKey === draftKey;
                        const isActiveMarket = marketplaceSearch.activeKey === draftKey;

                        return (
                          <div key={draftKey} className="py-4 first:pt-2 last:pb-1 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                <GiftThumbnail
                                  title={draftGift.title}
                                  shape={draftGift.wrappingShape}
                                  size="sm"
                                  cachedPhotoUrl={getCachedThumbnailForGift(
                                    marketplaceSearch.cache,
                                    draftGift.title
                                  )}
                                  isLoading={Boolean(
                                    marketplaceSearch.prefetchingKeys[
                                      draftGift.title.trim().toLowerCase()
                                    ]
                                  )}
                                />

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C7A74]">
                                    <span className="font-semibold text-[#A61C24]">Draft</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="capitalize">
                                      {draftGift.wrappingShape} shape
                                    </span>
                                  </div>

                                  <h3 className="mt-1 text-lg font-semibold leading-snug text-[#16302B]">
                                    {draftGift.title}
                                  </h3>
                                  <p className="mt-1 text-sm text-[#42554F] leading-relaxed">
                                    {draftGift.whyItFits}
                                  </p>
                                </div>
                              </div>

                              <div className="font-mono text-base font-semibold tabular-nums text-[#16302B] shrink-0">
                                ~{formatEuro(draftGift.estimatedPriceEur)}
                              </div>
                            </div>

                            {/* Collapsible Gift Tag */}
                            <div className="rounded-xl border border-dashed border-[#D2C9BC] bg-[#FAF8F5] px-3.5 py-2.5">
                              <div className="flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  onClick={() =>
                                    setExpandedTags((prev) => ({
                                      ...prev,
                                      [draftKey]: !prev[draftKey],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16302B] hover:text-[#A61C24] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Gift-tag message</span>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onPrintTag(person.name, draftGift.giftTagMessage)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#16302B] bg-white border border-[#D9D1C5] hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Print Tag</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void copyTag(draftKey, draftGift.giftTagMessage)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#16302B] bg-white border border-[#D9D1C5] hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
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

                              {isExpanded && (
                                <p className="mt-2 pt-2 border-t border-[#E6DFD5] font-display text-sm italic text-[#16302B] leading-relaxed">
                                  “{draftGift.giftTagMessage}”
                                </p>
                              )}
                            </div>

                            {/* Draft Gift Actions */}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={savingDraftKey !== null}
                                onClick={() =>
                                  void handleSaveDraftItem(person.id, draftGift, draftKey)
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#A61C24] hover:bg-[#8E161D] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isSavingThis ? 'Saving...' : 'Save to Vault'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  marketplaceSearch.toggleSearch(
                                    draftKey,
                                    draftGift.title,
                                    person.budget
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                                onClick={() =>
                                  setShoppingGift({
                                    gift: { ...draftGift, id: draftKey },
                                    budget: person.budget,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Shopping List</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setWrappingTarget({
                                    title: draftGift.title,
                                    shape: draftGift.wrappingShape,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Start Wrapping</span>
                              </button>
                            </div>

                            {isActiveMarket && (
                              <MarketplaceLinks
                                giftTitle={draftGift.title}
                                maxPriceEur={person.budget}
                                listings={
                                  marketplaceSearch.cache[draftGift.title.trim().toLowerCase()]
                                }
                                isLoading={marketplaceSearch.loadingKey === draftKey}
                                isCached={Boolean(marketplaceSearch.servedFromCache[draftKey])}
                                error={marketplaceSearch.errors[draftKey] ?? null}
                                onRefresh={() =>
                                  marketplaceSearch.refreshSearch(
                                    draftKey,
                                    draftGift.title,
                                    person.budget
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
                ) : personGifts.length === 0 ? (
                  <p className="pt-4 text-sm text-[#6C7A74]">
                    {statusFilter === 'all'
                      ? `No saved gifts for ${person.name} yet.`
                      : `No ${statusFilter === 'bought' ? 'bought' : 'to-buy'} gifts for ${person.name}.`}
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0EAE0] mt-2">
                    {personGifts.map((gift) => {
                      const isExpanded = Boolean(expandedTags[gift.id]);
                      const isCopied = copiedId === gift.id;
                      const isBusy = busyGiftId === gift.id;
                      const isActiveMarket = marketplaceSearch.activeKey === gift.id;

                      return (
                        <div key={gift.id} className="py-4 first:pt-3 last:pb-1 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3.5 min-w-0 flex-1">
                              <GiftThumbnail
                                title={gift.title}
                                shape={gift.wrappingShape}
                                size="sm"
                                cachedPhotoUrl={getCachedThumbnailForGift(
                                  marketplaceSearch.cache,
                                  gift.title
                                )}
                                isLoading={Boolean(
                                  marketplaceSearch.prefetchingKeys[gift.title.trim().toLowerCase()]
                                )}
                              />

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleToggleBought(gift)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      gift.bought
                                        ? 'bg-[#16302B] text-white border-[#16302B]'
                                        : 'bg-[#FAF8F5] text-[#16302B] border-[#D9D1C5] hover:bg-[#EFEAE2]'
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{gift.bought ? 'Bought' : 'Mark as bought'}</span>
                                  </button>

                                  <span className="text-xs text-[#6C7A74] capitalize">
                                    {gift.wrappingShape} shape
                                  </span>
                                </div>

                                <h3
                                  className={`mt-2 text-lg font-semibold leading-snug ${
                                    gift.bought ? 'line-through text-[#6C7A74]' : 'text-[#16302B]'
                                  }`}
                                >
                                  {gift.title}
                                </h3>
                                <p className="mt-1 text-sm text-[#42554F] leading-relaxed">
                                  {gift.whyItFits}
                                </p>
                              </div>
                            </div>

                            <div className="font-mono text-base font-semibold tabular-nums text-[#16302B] shrink-0">
                              ~{formatEuro(gift.estimatedPriceEur)}
                            </div>
                          </div>

                          {/* Collapsible Gift Tag */}
                          <div className="rounded-xl border border-dashed border-[#D2C9BC] bg-[#FAF8F5] px-3.5 py-2.5">
                            <div className="flex items-center justify-between gap-3">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedTags((prev) => ({
                                    ...prev,
                                    [gift.id]: !prev[gift.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16302B] hover:text-[#A61C24] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>Gift-tag message</span>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onPrintTag(person.name, gift.giftTagMessage)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#16302B] bg-white border border-[#D9D1C5] hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Print Tag</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void copyTag(gift.id, gift.giftTagMessage)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#16302B] bg-white border border-[#D9D1C5] hover:bg-[#F3EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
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

                            {isExpanded && (
                              <p className="mt-2 pt-2 border-t border-[#E6DFD5] font-display text-sm italic text-[#16302B] leading-relaxed">
                                “{gift.giftTagMessage}”
                              </p>
                            )}
                          </div>

                          {/* Gift Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  marketplaceSearch.toggleSearch(gift.id, gift.title, person.budget)
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                                onClick={() => setShoppingGift({ gift, budget: person.budget })}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Shopping List</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setWrappingTarget({
                                    title: gift.title,
                                    shape: gift.wrappingShape,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D9D1C5] bg-[#FAF8F5] hover:bg-[#EFEAE2] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Start Wrapping</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteGift(gift.id)}
                              aria-label={`Remove ${gift.title}`}
                              className="p-1.5 rounded-lg text-[#86928D] hover:text-[#B91C1C] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>

                          {isActiveMarket && (
                            <MarketplaceLinks
                              giftTitle={gift.title}
                              maxPriceEur={person.budget}
                              listings={marketplaceSearch.cache[gift.title.trim().toLowerCase()]}
                              isLoading={marketplaceSearch.loadingKey === gift.id}
                              isCached={Boolean(marketplaceSearch.servedFromCache[gift.id])}
                              error={marketplaceSearch.errors[gift.id] ?? null}
                              onRefresh={() =>
                                marketplaceSearch.refreshSearch(gift.id, gift.title, person.budget)
                              }
                              onClose={marketplaceSearch.closeSearch}
                            />
                          )}
                        </div>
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
