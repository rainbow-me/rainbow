import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';
import useAccountSettings from '@/hooks/useAccountSettings';
import * as i18n from '@/languages';
import Routes from '@/navigation/routesNames';
import { useUserAssetSearch } from '@/state/assets/userAssetsSearch';

import { useOpenPositionPrerequisite } from './useOpenPositionPrerequisite';

const navigateToAddCash = vi.hoisted(() => vi.fn());
const handleAction = vi.hoisted(() => vi.fn());

vi.mock('@/features/perps/stores/hyperliquidAccountStore', () => ({
  useHyperliquidAccountStore: createBaseStore(() => ({ hasBalance: () => false })),
}));
vi.mock('@/state/assets/userAssetsSearch', () => ({ useUserAssetSearch: createBaseStore(() => ({ defaultAssetIds: [] })) }));
vi.mock('@/features/cash/navigation/useAddCashRoute', () => ({ useAddCashRoute: () => ({ navigateToAddCash }) }));
vi.mock('@/hooks/useAccountSettings', () => ({ default: vi.fn(() => ({ language: 'en_US' })) }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction } }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

let prerequisite: ReturnType<typeof useOpenPositionPrerequisite>;

function Consumer() {
  prerequisite = useOpenPositionPrerequisite();
  return null;
}

function render({ perps, onchain }: { perps: boolean; onchain: boolean }) {
  useHyperliquidAccountStore.setState({ hasBalance: () => perps });
  useUserAssetSearch.setState({ defaultAssetIds: onchain ? ['eth_1'] : [] });
  act(() => renderer.render(<Consumer />, 111, undefined, undefined));
}

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(111));
  vi.clearAllMocks();
  i18n.updateLanguageLocale(i18n.Language.EN_US);
  vi.mocked(useAccountSettings).mockReturnValue({ language: i18n.Language.EN_US } as ReturnType<typeof useAccountSettings>);
});

it.each([{ onchain: false }, { onchain: true }])('needs no funding with a perps balance (onchain assets: $onchain)', ({ onchain }) => {
  render({ perps: true, onchain });
  expect(prerequisite).toBeUndefined();
});

it('offers a deposit with onchain assets and no perps balance', () => {
  render({ perps: false, onchain: true });
  expect(prerequisite?.label).toBe(i18n.t(i18n.l.perps.deposit.title));

  prerequisite?.navigate();
  expect(handleAction).toHaveBeenCalledExactlyOnceWith(Routes.PERPS_DEPOSIT_SCREEN);
  expect(navigateToAddCash).not.toHaveBeenCalled();
});

it('offers to fund the wallet with no perps balance or onchain assets', () => {
  render({ perps: false, onchain: false });
  expect(prerequisite?.label).toBe(i18n.t(i18n.l.perps.actions.fund_wallet));

  // Buttons call this with a press event, which navigateToAddCash would treat as its navigate callback
  const onPress: (event: object) => void = prerequisite!.navigate;
  onPress({});
  expect(navigateToAddCash).toHaveBeenCalledExactlyOnceWith();
  expect(handleAction).not.toHaveBeenCalled();
});

it('translates the label again when the language changes', () => {
  render({ perps: false, onchain: true });
  const englishLabel = prerequisite?.label;

  i18n.updateLanguageLocale(i18n.Language.ES_419);
  vi.mocked(useAccountSettings).mockReturnValue({ language: i18n.Language.ES_419 } as ReturnType<typeof useAccountSettings>);
  render({ perps: false, onchain: true });

  expect(prerequisite?.label).toBe(i18n.t(i18n.l.perps.deposit.title));
  expect(prerequisite?.label).not.toBe(englishLabel);
});
