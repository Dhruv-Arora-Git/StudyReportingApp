import { useState } from 'react';
import {
  Check,
  Crown,
  Gift,
  Loader2,
  Palette,
  Plus,
  Shield,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  createPersonalReward,
  deletePersonalReward,
  equipCosmetic,
  purchaseShopItem,
  redeemPersonalReward,
  activatePerk,
} from '../lib/api';
import { formatIstDateLabel, getTodayIst } from '../lib/dateIst';
import { formatSparks } from '../lib/gamification';
import { useToast } from '../contexts/ToastContext';
import {
  Avatar,
  AVATAR_BACKGROUNDS,
  AVATAR_PRESETS,
  getInitials,
  SIGNATURE_FONT_COLORS,
  SIGNATURE_FONTS,
} from './Avatar';
import type {
  PerkUsage,
  PersonalReward,
  Profile,
  ShopItem,
  SparksTransaction,
  UserInventoryItem,
} from '../types/database';

interface SparksShopSectionProps {
  profile: Profile;
  shopItems: ShopItem[];
  inventory: UserInventoryItem[];
  perkUsages: PerkUsage[];
  personalRewards: PersonalReward[];
  transactions?: SparksTransaction[];
  activeSubTab: 'shop' | 'treats';
  onRefreshAll: () => Promise<void>;
}

const PERK_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  streak_freeze: Snowflake,
  target_flex: SlidersHorizontal,
  penalty_waiver: Shield,
};

const FLAIR_PRESETS = ['Mock Slayer', 'Night Owl', 'Relentless', 'Early Bird', 'Deep Work'];

const TREAT_PRESETS = [
  { title: 'Watch a movie or 2 episodes', cost: 300 },
  { title: 'Order favorite meal / café outing', cost: 500 },
  { title: 'Buy a new book / full Sunday off', cost: 800 },
];

export function SparksShopSection({
  profile,
  shopItems,
  inventory,
  perkUsages,
  personalRewards,
  transactions = [],
  activeSubTab,
  onRefreshAll,
}: SparksShopSectionProps) {
  const { pushToast } = useToast();
  const todayIst = getTodayIst();
  const monthPrefix = todayIst.slice(0, 7);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [perkDates, setPerkDates] = useState<Record<string, string>>({
    streak_freeze: todayIst,
    target_flex: todayIst,
    penalty_waiver: todayIst,
  });
  const [flairInput, setFlairInput] = useState(profile.equipped_flair ?? '');

  // Personal rewards state
  const [treatTitle, setTreatTitle] = useState('');
  const [treatCost, setTreatCost] = useState('300');
  const [addingTreat, setAddingTreat] = useState(false);
  const [claimedTicket, setClaimedTicket] = useState<{
    title: string;
    cost: number;
    newBalance: number;
  } | null>(null);

  const [selectedIconId, setSelectedIconId] = useState(() => {
    if (profile.avatar_url?.startsWith('icon:')) {
      return profile.avatar_url.slice(5).split('|')[0] || AVATAR_PRESETS[0].id;
    }
    return AVATAR_PRESETS[0].id;
  });
  const [selectedIconBg, setSelectedIconBg] = useState(() => {
    if (profile.avatar_url?.startsWith('icon:')) {
      return profile.avatar_url.slice(5).split('|')[1] || '';
    }
    return '';
  });
  const [selectedSigFont, setSelectedSigFont] = useState(() => {
    if (profile.avatar_url?.startsWith('sig:')) {
      return profile.avatar_url.slice(4).split('|')[0] || SIGNATURE_FONTS[0].id;
    }
    return SIGNATURE_FONTS[0].id;
  });
  const [selectedSigBg, setSelectedSigBg] = useState(() => {
    if (profile.avatar_url?.startsWith('sig:')) {
      return profile.avatar_url.slice(4).split('|')[1] || AVATAR_BACKGROUNDS[1].id;
    }
    return AVATAR_BACKGROUNDS[1].id;
  });
  const [selectedSigColor, setSelectedSigColor] = useState(() => {
    if (profile.avatar_url?.startsWith('sig:')) {
      return profile.avatar_url.slice(4).split('|')[2] || SIGNATURE_FONT_COLORS[0].id;
    }
    return SIGNATURE_FONT_COLORS[0].id;
  });

  const inventoryMap = new Map(inventory.map((i) => [i.item_id, i]));
  const perks = shopItems.filter((i) => i.category === 'perk' && i.is_active);
  const frames = shopItems.filter((i) => i.category === 'frame' && i.is_active);
  const flairItem = shopItems.find((i) => i.id === 'flair_custom' && i.is_active);
  const flairUnlocked = (inventoryMap.get('flair_custom')?.quantity ?? 0) > 0;
  const iconPackItem = shopItems.find((i) => i.id === 'avatar_icon_pack' && i.is_active);
  const iconPackUnlocked = (inventoryMap.get('avatar_icon_pack')?.quantity ?? 0) > 0;
  const sigItem = shopItems.find((i) => i.id === 'avatar_signature' && i.is_active);
  const sigUnlocked = (inventoryMap.get('avatar_signature')?.quantity ?? 0) > 0;

  const handleBuy = async (item: ShopItem) => {
    setBusyId(item.id);
    try {
      await purchaseShopItem(item.id);
      await onRefreshAll();
      pushToast({ title: 'Purchased!', message: `${item.name} added to your inventory.`, variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Purchase failed', message: err instanceof Error ? err.message : 'Unable to purchase item.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUsePerk = async (itemId: 'streak_freeze' | 'target_flex' | 'penalty_waiver') => {
    const targetDate = perkDates[itemId] || todayIst;
    setBusyId(`use:${itemId}`);
    try {
      await activatePerk(itemId, targetDate);
      await onRefreshAll();
      pushToast({ title: 'Perk activated', message: `Applied for ${formatIstDateLabel(targetDate)}.`, variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Could not apply perk', message: err instanceof Error ? err.message : 'Action failed.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipFrame = async (frameId: string | null) => {
    setBusyId(`equip:${frameId ?? 'none'}`);
    try {
      await equipCosmetic('frame', frameId);
      await onRefreshAll();
      pushToast({ title: frameId ? 'Frame equipped' : 'Frame removed', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Update failed', message: err instanceof Error ? err.message : 'Could not update frame.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipFlair = async (value: string | null) => {
    setBusyId('equip:flair');
    try {
      await equipCosmetic('flair', value);
      if (value !== null) setFlairInput(value);
      else setFlairInput('');
      await onRefreshAll();
      pushToast({ title: value ? 'Flair updated' : 'Flair cleared', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Update failed', message: err instanceof Error ? err.message : 'Could not update flair.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipAvatar = async (value: string | null) => {
    setBusyId('equip:avatar');
    try {
      await equipCosmetic('avatar', value);
      await onRefreshAll();
      pushToast({ title: value ? 'Avatar updated!' : 'Avatar reset to default', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Update failed', message: err instanceof Error ? err.message : 'Could not update avatar.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTreat = async (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = Number(treatCost);
    if (treatTitle.trim().length < 2 || !Number.isFinite(costNum) || costNum < 50) {
      pushToast({
        title: 'Invalid treat',
        message: 'Enter a reward name and cost of at least 50 SPARKS.',
        variant: 'error',
      });
      return;
    }
    setAddingTreat(true);
    try {
      await createPersonalReward(profile.id, treatTitle, Math.round(costNum));
      setTreatTitle('');
      setTreatCost('300');
      await onRefreshAll();
      pushToast({ title: 'Personal reward added', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Create failed', message: err instanceof Error ? err.message : 'Could not add reward.', variant: 'error' });
    } finally {
      setAddingTreat(false);
    }
  };

  const handleQuickAddTreat = async (title: string, cost: number) => {
    setAddingTreat(true);
    try {
      await createPersonalReward(profile.id, title, cost);
      await onRefreshAll();
      pushToast({ title: 'Added to My Treats', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Create failed', message: err instanceof Error ? err.message : 'Could not add reward.', variant: 'error' });
    } finally {
      setAddingTreat(false);
    }
  };

  const handleRedeemTreat = async (reward: PersonalReward) => {
    setBusyId(`treat:${reward.id}`);
    try {
      const res = await redeemPersonalReward(reward.id);
      await onRefreshAll();
      setClaimedTicket({
        title: res.title,
        cost: res.cost,
        newBalance: res.new_balance,
      });
    } catch (err) {
      pushToast({ title: 'Cannot redeem', message: err instanceof Error ? err.message : 'Redemption failed.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTreat = async (rewardId: string) => {
    setBusyId(`del:${rewardId}`);
    try {
      await deletePersonalReward(rewardId);
      await onRefreshAll();
    } catch (err) {
      pushToast({ title: 'Delete failed', message: err instanceof Error ? err.message : 'Could not remove treat.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  if (activeSubTab === 'treats') {
    return (
      <div className="space-y-6">
        <div className="glass-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-white">Personal Rewards (My Treats)</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Create guilt-free real-world milestones and redeem your earned SPARKS for a reward ticket.
          </p>

          <form onSubmit={handleCreateTreat} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={treatTitle}
              onChange={(e) => setTreatTitle(e.target.value)}
              placeholder="e.g. Watch a movie, Café outing, New book..."
              maxLength={80}
              className="flex-1 rounded-xl border border-white/10 bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <div className="relative w-full sm:w-40">
              <input
                type="number"
                min={50}
                max={50000}
                step={10}
                value={treatCost}
                onChange={(e) => setTreatCost(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0A0D14] pl-3.5 pr-16 py-2.5 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                aria-label="Reward cost in SPARKS"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                SPARKS
              </span>
            </div>
            <button
              type="submit"
              disabled={addingTreat}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {addingTreat ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>Add Treat</span>
            </button>
          </form>

          {personalRewards.length === 0 && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400">Quick templates:</span>
                {TREAT_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    disabled={addingTreat}
                    onClick={() => handleQuickAddTreat(preset.title, preset.cost)}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-slate-300 hover:border-emerald-400/35 hover:text-white"
                  >
                    + {preset.title} ({preset.cost})
                  </button>
                ))}
              </div>
              <div className="rounded-xl border border-dashed border-white/15 bg-[#0A0D14]/40 p-6 text-center text-xs text-slate-400">
                Your saved treats will appear here. Add one above or click a template to get started.
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {personalRewards.map((reward) => {
              const canAfford = profile.sparks_balance >= reward.cost;
              const isBusy = busyId === `treat:${reward.id}` || busyId === `del:${reward.id}`;
              return (
                <div
                  key={reward.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{reward.title}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-num font-semibold text-amber-300">
                        {formatSparks(reward.cost)}
                      </span>
                      {reward.times_redeemed > 0 && (
                        <span>· Claimed {reward.times_redeemed}×</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!canAfford || isBusy}
                      onClick={() => handleRedeemTreat(reward)}
                      className="rounded-xl bg-amber-500/20 border border-amber-400/35 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                    >
                      {busyId === `treat:${reward.id}` ? 'Claiming...' : 'Claim'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteTreat(reward.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-rose-300"
                      aria-label={`Delete ${reward.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {claimedTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
            <div className="glass-card animate-modal-pop w-full max-w-sm rounded-2xl border border-emerald-400/30 p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                <Gift className="h-6 w-6" />
              </div>
              <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-emerald-300">
                Reward Claimed
              </p>
              <h3 className="mt-1 font-display text-xl font-bold text-white">{claimedTicket.title}</h3>
              <p className="mt-2 font-mono-num text-sm text-amber-300">
                -{formatSparks(claimedTicket.cost)} redeemed
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Remaining balance: {formatSparks(claimedTicket.newBalance)}
              </p>
              <button
                type="button"
                onClick={() => setClaimedTicket(null)}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <X className="hidden" />
                <span>Enjoy your break!</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Utility & Accountability Perks */}
      <div className="glass-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Snowflake className="h-5 w-5 text-blue-400" />
          <h2 className="font-display text-lg font-semibold text-white">Utility &amp; Accountability Perks</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Buy a perk with spendable SPARKS, then apply it to a specific date whenever you need it.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-3">
          {perks.map((item) => {
            const Icon = PERK_ICONS[item.id] ?? Sparkles;
            const ownedQty = inventoryMap.get(item.id)?.quantity ?? 0;
            const canAfford = profile.sparks_balance >= item.cost;
            const perkId = item.id as 'streak_freeze' | 'target_flex' | 'penalty_waiver';
            const boughtThisMonth = transactions.filter(
              (tx) =>
                tx.transaction_type === 'shop_purchase' &&
                tx.reference_id === item.id &&
                !tx.is_reversed &&
                tx.created_at.slice(0, 7) === monthPrefix
            ).length;
            const remainingThisMonth =
              item.monthly_limit != null ? Math.max(0, item.monthly_limit - boughtThisMonth) : null;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">{item.name}</p>
                        <p className="font-mono-num text-xs font-semibold text-amber-300">
                          {item.cost} SPARKS
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono-num text-[11px] font-semibold ${
                        ownedQty > 0
                          ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 bg-white/[0.04] text-slate-400'
                      }`}
                    >
                      Owned: {ownedQty}
                    </span>
                    {remainingThisMonth !== null && (
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-num text-[11px] text-slate-400">
                        {remainingThisMonth} left this mo
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{item.description}</p>
                </div>

                <div className="mt-4 space-y-2.5">
                  <button
                    type="button"
                    disabled={
                      !canAfford ||
                      busyId === item.id ||
                      (remainingThisMonth !== null && remainingThisMonth <= 0)
                    }
                    onClick={() => handleBuy(item)}
                    className="w-full rounded-xl bg-blue-500/20 border border-blue-400/35 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/30 disabled:opacity-40"
                  >
                    {busyId === item.id
                      ? 'Purchasing...'
                      : remainingThisMonth === 0
                        ? 'Monthly Limit Reached'
                        : `Buy for ${item.cost} SPARKS`}
                  </button>

                  {ownedQty > 0 ? (
                    <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                      <input
                        type="date"
                        value={perkDates[item.id] ?? todayIst}
                        onChange={(e) =>
                          setPerkDates((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="flex-1 rounded-lg border border-white/10 bg-[#121722] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                        aria-label={`Target date for ${item.name}`}
                      />
                      <button
                        type="button"
                        disabled={busyId === `use:${item.id}`}
                        onClick={() => handleUsePerk(perkId)}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {busyId === `use:${item.id}` ? '...' : 'Apply'}
                      </button>
                    </div>
                  ) : (
                    <p className="pt-1 text-center text-[11px] text-slate-500">
                      Purchase to unlock date selector
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {perkUsages.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3 text-xs text-slate-400">
            <span className="font-semibold text-slate-300">Recent active perks:</span>
            {perkUsages.slice(0, 6).map((u) => (
              <span
                key={u.id}
                className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-slate-300"
              >
                {u.item_id.replace(/_/g, ' ')} · {formatIstDateLabel(u.target_date)}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 2. Avatar Frames & Leaderboard Flair */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Avatar Frames */}
        <div className="glass-card rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-white">Avatar Frames</h2>
          <p className="mt-1 text-xs text-slate-400">
            Permanent glowing rings around your avatar on the Leaderboard and top bar.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {frames.map((frame) => {
              const owned = (inventoryMap.get(frame.id)?.quantity ?? 0) > 0;
              const equipped = profile.equipped_frame === frame.id;
              const canAfford = profile.sparks_balance >= frame.cost;

              return (
                <div
                  key={frame.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={profile.full_name}
                      avatarUrl={profile.avatar_url}
                      frame={frame.id}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{frame.name}</p>
                      <p className="font-mono-num text-[11px] text-amber-300">
                        {owned ? 'Unlocked' : `${frame.cost} SPARKS`}
                      </p>
                    </div>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      disabled={busyId === `equip:${frame.id}`}
                      onClick={() => handleEquipFrame(equipped ? null : frame.id)}
                      className={`w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                          : 'bg-white/10 text-white hover:bg-white/15'
                      }`}
                    >
                      {equipped ? 'Equipped (Click to remove)' : 'Equip Frame'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford || busyId === frame.id}
                      onClick={() => handleBuy(frame)}
                      className="w-full rounded-lg bg-blue-500/20 border border-blue-400/35 px-2.5 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/30 disabled:opacity-40"
                    >
                      Unlock ({frame.cost})
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Leaderboard Status Flair */}
        {flairItem && (
          <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="h-5 w-5 text-violet-400" />
                  <h2 className="font-display text-lg font-semibold text-white">Leaderboard Status Flair</h2>
                </div>
                <span className="font-mono-num text-xs font-semibold text-amber-300">
                  {flairUnlocked ? 'Unlocked' : `${flairItem.cost} SPARKS`}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{flairItem.description}</p>

              {!flairUnlocked ? (
                <button
                  type="button"
                  disabled={profile.sparks_balance < flairItem.cost || busyId === flairItem.id}
                  onClick={() => handleBuy(flairItem)}
                  className="mt-4 w-full rounded-xl bg-violet-500/20 border border-violet-400/35 px-4 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/30 disabled:opacity-40"
                >
                  {busyId === flairItem.id ? 'Unlocking...' : `Unlock Status Flair (${flairItem.cost} SPARKS)`}
                </button>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {FLAIR_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFlairInput(preset)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          flairInput === preset
                            ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                            : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={flairInput}
                      onChange={(e) => setFlairInput(e.target.value)}
                      maxLength={18}
                      placeholder="Custom tag (max 18 chars)"
                      className="flex-1 rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busyId === 'equip:flair' || flairInput.trim().length < 2}
                      onClick={() => handleEquipFlair(flairInput)}
                      className="inline-flex items-center gap-1 rounded-xl bg-violet-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-400 disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save</span>
                    </button>
                    {profile.equipped_flair && (
                      <button
                        type="button"
                        disabled={busyId === 'equip:flair'}
                        onClick={() => handleEquipFlair(null)}
                        className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Live Leaderboard Preview */}
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Leaderboard Preview
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-num text-xs font-bold text-slate-400">#1</span>
                  <Avatar
                    name={profile.full_name}
                    avatarUrl={profile.avatar_url}
                    frame={profile.equipped_frame}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-display text-sm font-semibold text-white">
                        {profile.full_name}
                      </span>
                      <span className="shrink-0 rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                        {flairInput.trim() || profile.equipped_flair || 'Mock Slayer'}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-400">
                      {profile.target_exam} · 🔥 {profile.current_streak}d
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Avatar Studio: Custom Icon Pack + Signature Initials */}
      {(iconPackItem || sigItem) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Custom Icon & Background Color */}
          {iconPackItem && (
            <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Palette className="h-5 w-5 text-cyan-400" />
                    <h2 className="font-display text-lg font-semibold text-white">
                      {iconPackItem.name}
                    </h2>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-amber-300">
                    {iconPackUnlocked ? 'Unlocked' : `${iconPackItem.cost.toLocaleString('en-US')} SPARKS`}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{iconPackItem.description}</p>

                <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3">
                  <Avatar
                    name={profile.full_name}
                    avatarUrl={`icon:${selectedIconId}${selectedIconBg ? `|${selectedIconBg}` : ''}`}
                    frame={profile.equipped_frame}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">Icon Preview</p>
                    <p className="text-[11px] text-slate-400">
                      {AVATAR_PRESETS.find((p) => p.id === selectedIconId)?.label ?? 'Icon'}
                      {selectedIconBg
                        ? ` · ${AVATAR_BACKGROUNDS.find((b) => b.id === selectedIconBg)?.label ?? ''}`
                        : ' · Default color'}
                    </p>
                  </div>
                </div>

                {/* Icon Grid */}
                <div className="mt-3 grid grid-cols-6 gap-2">
                  {AVATAR_PRESETS.map((preset) => {
                    const Icon = preset.Icon;
                    const active = selectedIconId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedIconId(preset.id)}
                        title={preset.label}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[10px] transition-all ${
                          active
                            ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                            : 'border-white/[0.08] bg-[#0A0D14]/60 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span className="truncate max-w-full">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Background Swatches */}
                <div className="mt-3">
                  <p className="text-[11px] font-medium text-slate-400 mb-1.5">Background Color</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedIconBg('')}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        selectedIconBg === ''
                          ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      Auto
                    </button>
                    {AVATAR_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setSelectedIconBg(bg.id)}
                        title={bg.label}
                        style={{ background: `linear-gradient(135deg, ${bg.from}, ${bg.to})` }}
                        className={`h-6 w-6 rounded-full transition-transform ${
                          selectedIconBg === bg.id
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        aria-label={bg.label}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {!iconPackUnlocked ? (
                <button
                  type="button"
                  disabled={profile.sparks_balance < iconPackItem.cost || busyId === iconPackItem.id}
                  onClick={() => handleBuy(iconPackItem)}
                  className="w-full rounded-xl bg-cyan-500/20 border border-cyan-400/35 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
                >
                  {busyId === iconPackItem.id
                    ? 'Unlocking...'
                    : `Unlock Custom Icon & Color (${iconPackItem.cost} SPARKS)`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyId === 'equip:avatar'}
                  onClick={() =>
                    handleEquipAvatar(
                      `icon:${selectedIconId}${selectedIconBg ? `|${selectedIconBg}` : ''}`
                    )
                  }
                  className="w-full rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-400 disabled:opacity-40"
                >
                  Apply Custom Icon
                </button>
              )}
            </div>
          )}

          {/* Signature Initials Avatar (Most Costly Flagship Item) */}
          {sigItem && (
            <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl border border-amber-400/25 p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="h-5 w-5 text-amber-400" />
                    <h2 className="font-display text-lg font-semibold text-white">
                      {sigItem.name}
                    </h2>
                  </div>
                  <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-mono-num text-xs font-semibold text-amber-300">
                    {sigUnlocked ? 'Unlocked' : `${sigItem.cost.toLocaleString('en-US')} SPARKS`}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{sigItem.description}</p>

                <div className="mt-4 flex items-center gap-3.5 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5">
                  <Avatar
                    name={profile.full_name}
                    avatarUrl={`sig:${selectedSigFont}|${selectedSigBg}|${selectedSigColor}`}
                    frame={profile.equipped_frame}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
                      {getInitials(profile.full_name)} Signature Preview
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {SIGNATURE_FONTS.find((f) => f.id === selectedSigFont)?.label} ·{' '}
                      {AVATAR_BACKGROUNDS.find((b) => b.id === selectedSigBg)?.label} ·{' '}
                      {SIGNATURE_FONT_COLORS.find((c) => c.id === selectedSigColor)?.label}
                    </p>
                  </div>
                </div>

                {/* Signature Font Options */}
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SIGNATURE_FONTS.map((font) => {
                    const active = selectedSigFont === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => setSelectedSigFont(font.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${
                          active
                            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                            : 'border-white/[0.08] bg-[#0A0D14]/60 text-slate-300 hover:text-white'
                        }`}
                      >
                        <span className="text-[11px] font-medium truncate">{font.label}</span>
                        <span
                          style={{
                            fontFamily: font.fontFamily,
                            fontStyle: font.italic ? 'italic' : 'normal',
                          }}
                          className="text-base font-bold text-white shrink-0"
                        >
                          {getInitials(profile.full_name)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Font Color Swatches */}
                <div className="mt-3">
                  <p className="text-[11px] font-medium text-slate-400 mb-1.5">Font Color</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {SIGNATURE_FONT_COLORS.map((fg) => (
                      <button
                        key={fg.id}
                        type="button"
                        onClick={() => setSelectedSigColor(fg.id)}
                        title={fg.label}
                        style={{ backgroundColor: fg.hex }}
                        className={`h-6 w-6 rounded-full border border-white/25 transition-transform ${
                          selectedSigColor === fg.id
                            ? 'ring-2 ring-amber-400 scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        aria-label={fg.label}
                      />
                    ))}
                  </div>
                </div>

                {/* Background Swatches */}
                <div className="mt-3">
                  <p className="text-[11px] font-medium text-slate-400 mb-1.5">Background Color</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {AVATAR_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setSelectedSigBg(bg.id)}
                        title={bg.label}
                        style={{ background: `linear-gradient(135deg, ${bg.from}, ${bg.to})` }}
                        className={`h-6 w-6 rounded-full transition-transform ${
                          selectedSigBg === bg.id
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        aria-label={bg.label}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {!sigUnlocked ? (
                <button
                  type="button"
                  disabled={profile.sparks_balance < sigItem.cost || busyId === sigItem.id}
                  onClick={() => handleBuy(sigItem)}
                  className="w-full rounded-xl bg-amber-500/20 border border-amber-400/40 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                >
                  {busyId === sigItem.id
                    ? 'Unlocking...'
                    : `Unlock Signature Initials (${sigItem.cost.toLocaleString('en-US')} SPARKS)`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyId === 'equip:avatar'}
                  onClick={() =>
                    handleEquipAvatar(`sig:${selectedSigFont}|${selectedSigBg}|${selectedSigColor}`)
                  }
                  className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                >
                  Apply Signature Avatar
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
