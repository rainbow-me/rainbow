import { ACCESS_CONTROL } from 'react-native-keychain';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import Navigation from '@/navigation/Navigation';

import { AuthenticationCancelledError } from './authenticationCancelledError';
import { authenticateWithPINAndCreateIfNeeded, ErrorType, getObject, set } from './keychain';
import { pinKey } from './keychainConstants';

const native = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), decrypt: vi.fn(), encrypt: vi.fn() }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('react-native-dotenv', () => ({ RAINBOW_MASTER_KEY: 'test-master-key' }));
vi.mock('react-native-keychain', () => ({
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device' },
  ACCESS_CONTROL: { USER_PRESENCE: 'UserPresence' },
  getInternetCredentials: native.read,
  setInternetCredentials: native.write,
  isPasscodeAuthAvailable: vi.fn().mockResolvedValue(false),
}));
vi.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined }) }));
vi.mock('@/handlers/aesEncryption', () => ({
  default: class {
    decrypt = native.decrypt;
    encrypt = native.encrypt;
  },
}));
vi.mock('@/logger', () => ({
  logger: { debug: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn(), DebugContext: { keychain: 'keychain' } },
  RainbowError: class extends Error {},
  ensureError: (error: unknown) => (error instanceof Error ? error : new Error(String(error))),
}));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: vi.fn() } }));
vi.mock('@/navigation/routesNames', () => ({ default: { PIN_AUTHENTICATION_SCREEN: 'PinAuthentication' } }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  native.read.mockImplementation(async (key: string) => ({ password: key === pinKey ? 'encrypted-pin' : '{"cipher":"private"}' }));
  native.decrypt.mockImplementation(async (_pin: string, value: string) => (value === 'encrypted-pin' ? '1234' : '{"value":"secret"}'));
});
afterEach(() => vi.useRealTimers());

async function cancelPIN() {
  await vi.waitFor(() => expect(Navigation.handleAction).toHaveBeenCalledWith('PinAuthentication', expect.any(Object)));
  const [, params] = vi.mocked(Navigation.handleAction).mock.calls[0];
  (params as unknown as { onCancel: () => void }).onCancel();
  await vi.advanceTimersByTimeAsync(500);
}

it('returns UserCanceled when an Android private-key read is canceled, without decrypting the key', async () => {
  const read = getObject('private-key').catch(error => error);
  await cancelPIN();
  expect(await read).toEqual({ value: undefined, error: ErrorType.UserCanceled });
  expect(native.decrypt).toHaveBeenCalledTimes(1);
  expect(native.write).not.toHaveBeenCalled();
});

it('rejects canceled PIN setup with a typed cancellation', async () => {
  native.read.mockResolvedValue(false);
  const result = authenticateWithPINAndCreateIfNeeded().catch(error => error);
  await cancelPIN();
  expect(await result).toBeInstanceOf(AuthenticationCancelledError);
  expect(native.write).not.toHaveBeenCalled();
});

it('does not replace a private key when its write authentication is canceled', async () => {
  const result = set('private-key', 'replacement', { accessControl: ACCESS_CONTROL.USER_PRESENCE }).catch(error => error);
  await cancelPIN();
  expect(await result).toBeInstanceOf(AuthenticationCancelledError);
  expect(native.encrypt).not.toHaveBeenCalled();
  expect(native.write).not.toHaveBeenCalled();
});

it('still decrypts a private key after successful PIN authentication', async () => {
  const read = getObject('private-key');
  await vi.waitFor(() => expect(Navigation.handleAction).toHaveBeenCalled());
  const [, params] = vi.mocked(Navigation.handleAction).mock.calls[0];
  (params as unknown as { onSuccess: (pin: string) => void }).onSuccess('1234');
  await vi.advanceTimersByTimeAsync(500);
  await expect(read).resolves.toEqual({ value: { value: 'secret' }, error: undefined });
});

it.each([new Error('Keychain unavailable'), undefined])('keeps unexpected read failures distinct from cancellation (%s)', async error => {
  native.read.mockRejectedValue(error);
  await expect(getObject('private-key')).resolves.toEqual({ value: undefined, error: ErrorType.Unknown });
});

it('preserves the native keychain cancellation result', async () => {
  native.read.mockRejectedValue(new Error('User canceled the operation.'));
  await expect(getObject('private-key')).resolves.toEqual({ value: undefined, error: ErrorType.UserCanceled });
});
