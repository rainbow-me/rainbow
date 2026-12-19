import { beforeEach, expect, it, vi } from 'vitest';

import { AuthenticationCancelledError } from '@/features/local-auth/authenticationCancelledError';

import { SolanaMvpMenu } from './SolanaMvpMenu';

const mocks = vi.hoisted(() => ({ enable: vi.fn(), alert: vi.fn(), setBusy: vi.fn() }));
vi.mock('react', () => {
  const hooks = { useRef: (current: unknown) => ({ current }), useState: () => [false, mocks.setBusy] };
  return { default: hooks, ...hooks };
});
vi.mock('@/features/solana/hooks/useIsSolanaEnabled', () => ({ useIsSolanaEnabled: () => true }));
vi.mock('@/features/wallet/data/enableSolanaAccount', () => ({ enableSolanaAccount: mocks.enable }));
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: mocks.alert } }));
vi.mock('@/screens/SettingsSheet/components/Menu', () => ({ Menu: 'Menu' }));
vi.mock('@/screens/SettingsSheet/components/MenuItem', () => ({
  MenuItem: Object.assign((props: unknown) => ({ type: 'MenuItem', props }), { Title: 'Title' }),
}));

type Element = { type: unknown; props: { children?: unknown; [key: string]: unknown } };
function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  if (typeof element.type === 'function') return elements(element.type(element.props));
  return [element, ...elements(element.props.children)];
}
function enableButton() {
  const item = elements(SolanaMvpMenu()).find(element => element.props.testID === 'solana-mvp-enable');
  if (!item) throw new Error('Enable Solana button was not rendered');
  return item.props.onPress as () => Promise<void>;
}

beforeEach(() => vi.resetAllMocks());

it('silently dismisses cancellation and allows enabling again', async () => {
  mocks.enable.mockRejectedValueOnce(new AuthenticationCancelledError()).mockResolvedValueOnce({ index: 0, address: 'test-address' });
  const press = enableButton();
  await press();
  expect(mocks.alert).not.toHaveBeenCalled();
  expect(mocks.setBusy).toHaveBeenLastCalledWith(false);
  await press();
  expect(mocks.enable).toHaveBeenCalledTimes(2);
  expect(mocks.alert).toHaveBeenCalledWith('Solana enabled', expect.stringContaining('test-address'));
});

it('continues to show genuine failures and releases the busy state', async () => {
  mocks.enable.mockRejectedValue(new Error('Unable to unlock the recovery phrase.'));
  await enableButton()();
  expect(mocks.alert).toHaveBeenCalledWith('Solana test', 'Unable to unlock the recovery phrase.');
  expect(mocks.setBusy).toHaveBeenLastCalledWith(false);
});
