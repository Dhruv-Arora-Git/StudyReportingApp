import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SparksShopSection } from '../SparksShopSection';
import * as api from '../../lib/api';
import type { PersonalReward, Profile, ShopItem, UserInventoryItem } from '../../types/database';

vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ pushToast: vi.fn() }),
}));

const mockProfile: Profile = {
  id: 'u1',
  email: 'rahul@example.com',
  full_name: 'Rahul Sharma',
  prep_category: 'full_time',
  daily_target_hours: 8,
  target_exam: 'GATE',
  avatar_url: null,
  avatar_color: '#6366F1',
  equipped_frame: null,
  equipped_flair: null,
  role: 'student',
  status: 'approved',
  rejection_reason: null,
  is_active: true,
  sparks_balance: 500,
  lifetime_sparks: 800,
  current_streak: 5,
  longest_streak: 10,
  total_study_hours: 120,
  approved_at: null,
  approved_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-19T00:00:00Z',
};

const mockShopItems: ShopItem[] = [
  {
    id: 'streak_freeze',
    name: 'Streak Freeze',
    description: 'Protect your streak on a planned off-day.',
    category: 'perk',
    cost: 250,
    monthly_limit: 2,
    is_active: true,
    metadata: {},
    sort_order: 10,
    updated_at: '2026-12-19T00:00:00Z',
  },
  {
    id: 'frame_electric',
    name: 'Electric Blue Ring',
    description: 'Glowing blue ring.',
    category: 'frame',
    cost: 150,
    monthly_limit: null,
    is_active: true,
    metadata: {},
    sort_order: 40,
    updated_at: '2026-12-19T00:00:00Z',
  },
  {
    id: 'flair_custom',
    name: 'Leaderboard Status Flair',
    description: 'Unlock once to set a short tag.',
    category: 'flair',
    cost: 300,
    monthly_limit: null,
    is_active: true,
    metadata: {},
    sort_order: 80,
    updated_at: '2026-12-19T00:00:00Z',
  },
];

describe('SparksShopSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows purchasing a perk and equipping an unlocked frame', async () => {
    const purchaseSpy = vi
      .spyOn(api, 'purchaseShopItem')
      .mockResolvedValue({ item_id: 'streak_freeze', new_balance: 250 });
    const equipSpy = vi.spyOn(api, 'equipCosmetic').mockResolvedValue();
    const onRefreshAll = vi.fn().mockResolvedValue(undefined);

    const inventory: UserInventoryItem[] = [
      {
        id: 'inv-1',
        user_id: 'u1',
        item_id: 'frame_electric',
        quantity: 1,
        metadata: {},
        acquired_at: '2026-12-18T00:00:00Z',
        updated_at: '2026-12-18T00:00:00Z',
      },
    ];

    render(
      <SparksShopSection
        profile={mockProfile}
        shopItems={mockShopItems}
        inventory={inventory}
        perkUsages={[]}
        personalRewards={[]}
        activeSubTab="shop"
        onRefreshAll={onRefreshAll}
      />
    );

    expect(screen.getByText('Owned: 0')).toBeInTheDocument();
    expect(screen.getByText('2 left this mo')).toBeInTheDocument();
    expect(screen.getByText('Leaderboard Preview')).toBeInTheDocument();
    expect(screen.getByText('Mock Slayer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Buy for 250 SPARKS' }));
    await waitFor(() => {
      expect(purchaseSpy).toHaveBeenCalledWith('streak_freeze');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Equip Frame' }));
    await waitFor(() => {
      expect(equipSpy).toHaveBeenCalledWith('frame', 'frame_electric');
    });
  });

  it('allows adding a treat from Quick Templates and redeeming a personal reward', async () => {
    const createSpy = vi.spyOn(api, 'createPersonalReward').mockResolvedValue({
      id: 'pr-new',
      user_id: 'u1',
      title: 'Watch a movie or 2 episodes',
      cost: 300,
      times_redeemed: 0,
      last_redeemed_at: null,
      is_archived: false,
      created_at: '2026-12-19T00:00:00Z',
    });
    const redeemSpy = vi
      .spyOn(api, 'redeemPersonalReward')
      .mockResolvedValue({ reward_id: 'pr-1', title: 'Movie Night', cost: 300, new_balance: 200 });
    const onRefreshAll = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <SparksShopSection
        profile={mockProfile}
        shopItems={mockShopItems}
        inventory={[]}
        perkUsages={[]}
        personalRewards={[]}
        activeSubTab="treats"
        onRefreshAll={onRefreshAll}
      />
    );

    expect(
      screen.getByText('Your saved treats will appear here. Add one above or click a template to get started.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ Watch a movie or 2 episodes (300)' }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith('u1', 'Watch a movie or 2 episodes', 300);
    });

    const rewards: PersonalReward[] = [
      {
        id: 'pr-1',
        user_id: 'u1',
        title: 'Movie Night',
        cost: 300,
        times_redeemed: 0,
        last_redeemed_at: null,
        is_archived: false,
        created_at: '2026-12-18T00:00:00Z',
      },
    ];

    rerender(
      <SparksShopSection
        profile={mockProfile}
        shopItems={mockShopItems}
        inventory={[]}
        perkUsages={[]}
        personalRewards={rewards}
        activeSubTab="treats"
        onRefreshAll={onRefreshAll}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Claim' }));
    await waitFor(() => {
      expect(redeemSpy).toHaveBeenCalledWith('pr-1');
      expect(screen.getByText('Reward Claimed')).toBeInTheDocument();
      expect(screen.getByText('Enjoy your break!')).toBeInTheDocument();
    });
  });
});
