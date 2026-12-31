import { runInNewContext } from 'node:vm';

import { type ReactElement } from 'react';

import { transformFileSync } from '@babel/core';
import Clipboard from '@react-native-clipboard/clipboard';
import { expect, it, vi } from 'vitest';

import { type SwapContextValue } from '../providers/swap-context-contract';
import { SwapAssetFields } from './SwapAssetFields';
import { SwapNativeInput } from './SwapNativeInput';

const context = vi.hoisted(() => ({ value: undefined as SwapContextValue | undefined }));
vi.mock('../providers/swap-context', () => ({ useSwapContext: () => context.value }));
vi.mock('./AnimatedSwapCoinIcon', () => ({ AnimatedSwapCoinIcon: 'Icon' }));

vi.mock('react', async original => ({ ...(await original<typeof import('react')>()), useState: (fn: () => unknown) => [fn(), vi.fn()] }));
vi.mock('react-native', () => ({ StyleSheet: { create: (styles: unknown) => styles }, View: 'View' }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'View' },
  useDerivedValue: (fn: () => unknown) => ({
    get value() {
      return fn();
    },
  }),
  useAnimatedReaction: () => undefined,
  useAnimatedStyle: (fn: () => unknown) => fn(),
  runOnJS: (fn: unknown) => fn,
}));
vi.mock('@react-native-clipboard/clipboard', () => ({ default: { setString: vi.fn() } }));
vi.mock('@react-native-masked-view/masked-view', () => ({ default: 'Mask' }));
vi.mock('@/components/buttons/GestureHandlerButton', () => ({ GestureHandlerButton: 'Button' }));
vi.mock('@/design-system', () => ({
  AnimatedText: 'Text',
  Box: 'Box',
  Column: 'Column',
  Columns: 'Columns',
  Stack: 'Stack',
  useColorMode: () => ({ isDarkMode: false }),
}));
vi.mock('./BalanceBadge', () => ({ BalanceBadge: 'BalanceBadge' }));
vi.mock('./CopyPasteMenu', () => ({ CopyPasteMenu: 'CopyPasteMenu' }));
vi.mock('./FadeMask', () => ({ FadeMask: 'FadeMask' }));
vi.mock('./SwapActionButton', () => ({ SwapActionButton: 'Action' }));
vi.mock('./SwapInputValuesCaret', () => ({ SwapInputValuesCaret: 'Caret' }));
vi.mock('@/languages', () => ({
  t: (key: string) => key,
  l: {
    swap: {
      select: 'Select',
      no_balance: 'No balance',
      token_to_swap: 'Token to swap',
      token_to_get: 'Token to get',
    },
  },
}));

type Element = ReactElement<Record<string, any>>;
function find(node: Element, type: unknown): Element {
  if (node.type === type) return node;
  for (const child of [node.props.children].flat()) {
    if (!child || typeof child !== 'object') continue;
    try {
      return find(child, type);
    } catch {
      /* Continue through siblings. */
    }
  }
  throw new Error(`Missing ${String(type)}`);
}
function state(symbol: string) {
  const values = { inputAmount: 1, outputAmount: 2, inputNativeValue: 3, outputNativeValue: 4 };
  const controller = {
    inputMethod: { value: 'inputAmount' },
    inputValues: {
      value: values,
      modify(fn: (v: typeof values) => typeof values) {
        this.value = fn(this.value);
      },
    },
    formattedInputAmount: { value: '1,234.5' },
    formattedOutputAmount: { value: '2' },
    formattedInputNativeValue: { value: '$3' },
    formattedOutputNativeValue: { value: '$4' },
    inputNativePrice: { value: 3 },
    outputNativePrice: { value: 2 },
    setValueToMaxSwappableAmount: vi.fn(),
  };
  const selected = { value: { symbol, balance: { amount: '5', display: `5 ${symbol}` } } };
  return {
    internalSelectedInputAsset: selected,
    internalSelectedOutputAsset: selected,
    SwapInputController: controller,
    outputQuotesAreDisabled: { value: false },
    focusedInput: { value: 'inputAmount' },
    SwapTextStyles: {},
    SwapNavigation: { handleInputPress: vi.fn(), handleOutputPress: vi.fn() },
    inputActionsDisabled: { value: false },
  } as unknown as SwapContextValue;
}

it.each(['ETH', 'SOL'])('shares amount, selection and balance interactions for %s', symbol => {
  const viewState = state(symbol);
  context.value = viewState;
  const onSelect = viewState.SwapNavigation.handleInputPress;
  const tree = SwapAssetFields({});
  const menu = find(tree, 'CopyPasteMenu');
  menu.props.onCopy();
  expect(Clipboard.setString).toHaveBeenLastCalledWith('1,234.5');
  menu.props.onPaste('2,345.6');
  expect(viewState.SwapInputController.inputValues.value.inputAmount).toBe(2345.6);
  expect(find(tree, 'Action').props.onPressWorklet).toBe(onSelect);
  expect(find(tree, 'BalanceBadge').props.label.value).toBe(`5 ${symbol}`);
  const balanceColumn = tree.props.children[1].props.children[1];
  balanceColumn.props.children.props.onPressWorklet();
  expect(viewState.SwapInputController.setValueToMaxSwappableAmount).toHaveBeenCalledOnce();
  const native = SwapNativeInput({ nativeInputType: 'inputNativeValue' });
  native.props.onPressWorklet();
  expect(viewState.focusedInput.value).toBe('inputNativeValue');
});

it('keeps exact-output restrictions and submission locking in shared fields', () => {
  const viewState = state('SOL');
  context.value = viewState;
  (viewState.outputQuotesAreDisabled as { value: boolean }).value = true;
  const explain = vi.fn();
  viewState.onOutputInputDisabled = explain;
  const output = SwapAssetFields({ output: true });
  const menu = find(output, 'CopyPasteMenu');
  expect(menu.props.onPaste).toBeUndefined();
  find(menu, 'Button').props.onPressWorklet();
  expect(explain).toHaveBeenCalledOnce();
  expect(viewState.focusedInput.value).toBe('inputAmount');
  (viewState.inputActionsDisabled as { value: boolean }).value = true;
  const locked = SwapAssetFields({});
  expect(find(locked, 'CopyPasteMenu').props.onPaste).toBeUndefined();
  locked.props.children[1].props.children[1].props.children.props.onPressWorklet();
  expect(viewState.SwapInputController.setValueToMaxSwappableAmount).not.toHaveBeenCalled();
  SwapNativeInput({ nativeInputType: 'inputNativeValue' }).props.onPressWorklet();
  expect(viewState.focusedInput.value).toBe('inputAmount');
});

it('shares empty selection, zero balance and selected-symbol updates', () => {
  const viewState = state('SOL');
  context.value = viewState;
  const tree = SwapAssetFields({});
  viewState.internalSelectedInputAsset.value!.balance.amount = '0';
  expect(find(tree, 'BalanceBadge').props.label.value).toBe('No balance');
  const selected = viewState.internalSelectedInputAsset as { value: unknown };
  selected.value = null;
  expect(find(tree, 'Action').props.label.value).toBe('Select');
  expect(find(tree, 'BalanceBadge').props.label.value).toBe('Token to swap');
});

it.each(['inputAmount', 'outputAmount'])('pastes into %s with the compiled worklet', amountKey => {
  const result = transformFileSync('src/__swaps__/screens/Swap/components/SwapAssetFields.tsx', { compact: false, envName: 'production' });
  // The UI thread runs this generated source with only the variables Reanimated captured, unlike the closure tested above.
  const worklets = [...(result?.code ?? '').matchAll(/code: ("function .*?")\s*[,}]/g)].map(match => JSON.parse(match[1]) as string);
  const source = worklets.find(worklet => worklet.includes('numericValue'));
  expect(source).toBeDefined();
  const paste = runInNewContext(`(${source})`);
  const values = { inputAmount: 1, outputAmount: 2 };
  expect({ ...paste.call({ __closure: { amountKey, numericValue: 25 } }, values) }).toEqual({ ...values, [amountKey]: 25 });
});
