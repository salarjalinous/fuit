import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import AccountScreen from '@/app/account';
import { signOut } from '@/lib/auth/profile';

jest.mock('expo-router', () => ({ router: { dismissAll: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ getSupabase: () => null }));
jest.mock('@/lib/analytics', () => ({
  analyticsOptedOut: () => false,
  setAnalyticsOptOut: jest.fn(),
}));
jest.mock('@/lib/auth/profile', () => ({
  useProfile: () => ({
    profile: { id: 'u1', username: 'salar', memberSince: '2026-12-13' },
    reload: () => {},
  }),
  signOut: jest.fn(async () => undefined),
  deleteAccount: jest.fn(),
}));
const mockMod = { is: false };
jest.mock('@/lib/moderation/api', () => ({ isModerator: jest.fn(async () => mockMod.is) }));
const mockQueue = { count: 0 };
jest.mock('@/lib/capture/queue', () => ({
  countQueued: jest.fn(async () => mockQueue.count),
  sessionUserId: jest.fn(async () => 'u1'),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockQueue.count = 0;
  mockMod.is = false;
});

it('shows Moderation only to moderators', async () => {
  await render(<AccountScreen />);
  await waitFor(() => expect(screen.getByTestId('account-sign-out')).toBeTruthy());
  expect(screen.queryByTestId('account-moderation')).toBeNull();
  mockMod.is = true;
  await render(<AccountScreen />);
  await waitFor(() => expect(screen.getByTestId('account-moderation')).toBeTruthy());
});

it('signs out straight away when nothing is waiting to upload', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await render(<AccountScreen />);
  await fireEvent.press(screen.getByTestId('account-sign-out'));
  await waitFor(() => expect(signOut).toHaveBeenCalled());
  expect(alert).not.toHaveBeenCalled();
  await waitFor(() => expect(router.dismissAll).toHaveBeenCalled());
});

it('warns that waiting captures leave the phone with the account', async () => {
  mockQueue.count = 2;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(<AccountScreen />);
  await fireEvent.press(screen.getByTestId('account-sign-out'));
  await waitFor(() => expect(alert).toHaveBeenCalled());
  const [title, message, buttons] = alert.mock.calls[0];
  expect(title).toBe('Sign out?');
  expect(message).toBe('2 captures are still waiting to upload. Signing out deletes them from this phone.');
  expect(signOut).not.toHaveBeenCalled();
  buttons?.find((b) => b.text === 'Sign out')?.onPress?.();
  await waitFor(() => expect(signOut).toHaveBeenCalled());
});
