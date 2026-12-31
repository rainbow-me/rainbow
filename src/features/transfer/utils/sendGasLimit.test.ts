import { describe, expect, it } from 'vitest';

import {
  getSendGasLimitEstimateKey,
  getSpeedUpChainId,
  getSpeedUpGasLimit,
  isSendGasLimitEstimateConfirmed,
  resolveSubmitGasLimit,
} from './sendGasLimit';

const NEW_ACCOUNT_TRANSFER_GAS = '204600';

describe('resolveSubmitGasLimit', () => {
  it('uses a fresh estimate above the stored limit and updates the fee', () => {
    expect(resolveSubmitGasLimit({ estimatedGasLimit: NEW_ACCOUNT_TRANSFER_GAS, requiresEstimate: true, storedGasLimit: '21000' })).toEqual(
      { gasLimit: NEW_ACCOUNT_TRANSFER_GAS, shouldUpdateTxFee: true }
    );
  });

  it('uses a fresh estimate equal to the stored limit', () => {
    expect(resolveSubmitGasLimit({ estimatedGasLimit: '21000', requiresEstimate: true, storedGasLimit: '21000' })).toEqual({
      gasLimit: '21000',
      shouldUpdateTxFee: true,
    });
  });

  it('keeps a stored limit that is higher than the fresh estimate', () => {
    expect(resolveSubmitGasLimit({ estimatedGasLimit: '21000', requiresEstimate: true, storedGasLimit: '50000' })).toEqual({
      gasLimit: '50000',
      shouldUpdateTxFee: false,
    });
  });

  it('refuses a native send without an estimate instead of falling back to the stored 21000', () => {
    expect(resolveSubmitGasLimit({ estimatedGasLimit: null, requiresEstimate: true, storedGasLimit: '21000' })).toBeNull();
  });

  it('keeps the stored limit for sends that do not require an estimate', () => {
    expect(resolveSubmitGasLimit({ estimatedGasLimit: null, requiresEstimate: false, storedGasLimit: '65000' })).toEqual({
      gasLimit: '65000',
      shouldUpdateTxFee: false,
    });
  });
});

describe('isSendGasLimitEstimateConfirmed', () => {
  const key = getSendGasLimitEstimateKey({
    amount: '0.5',
    assetAddress: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
    chainId: 1,
    toAddress: '0xAbCdEf0000000000000000000000000000000001',
  });

  it('is confirmed when the current gas limit comes from an estimate for the same transaction', () => {
    expect(
      isSendGasLimitEstimateConfirmed({
        currentGasLimit: NEW_ACCOUNT_TRANSFER_GAS,
        currentKey: key,
        estimate: { key, gasLimit: NEW_ACCOUNT_TRANSFER_GAS },
      })
    ).toBe(true);
    expect(isSendGasLimitEstimateConfirmed({ currentGasLimit: 21000, currentKey: key, estimate: { key, gasLimit: '21000' } })).toBe(true);
  });

  it('is not confirmed while the gas limit is still the default', () => {
    expect(isSendGasLimitEstimateConfirmed({ currentGasLimit: '21000', currentKey: key, estimate: null })).toBe(false);
    expect(
      isSendGasLimitEstimateConfirmed({
        currentGasLimit: '21000',
        currentKey: key,
        estimate: { key, gasLimit: NEW_ACCOUNT_TRANSFER_GAS },
      })
    ).toBe(false);
  });

  it('is not confirmed after a failed estimate', () => {
    expect(isSendGasLimitEstimateConfirmed({ currentGasLimit: '21000', currentKey: key, estimate: { key, gasLimit: null } })).toBe(false);
  });

  it('is not confirmed by an estimate for other inputs', () => {
    const otherAmountKey = getSendGasLimitEstimateKey({
      amount: '0.6',
      assetAddress: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
      chainId: 1,
      toAddress: '0xAbCdEf0000000000000000000000000000000001',
    });
    expect(
      isSendGasLimitEstimateConfirmed({
        currentGasLimit: '21000',
        currentKey: otherAmountKey,
        estimate: { key, gasLimit: '21000' },
      })
    ).toBe(false);
    expect(isSendGasLimitEstimateConfirmed({ currentGasLimit: '21000', currentKey: null, estimate: { key, gasLimit: '21000' } })).toBe(
      false
    );
  });
});

describe('getSendGasLimitEstimateKey', () => {
  it('ignores address casing', () => {
    expect(getSendGasLimitEstimateKey({ amount: '1', assetAddress: '0xABC', chainId: 1, toAddress: '0xDEF' })).toBe(
      getSendGasLimitEstimateKey({ amount: '1', assetAddress: '0xabc', chainId: 1, toAddress: '0xdef' })
    );
  });
});

describe('getSpeedUpGasLimit', () => {
  it('takes the fresh estimate when it is higher than the original limit', () => {
    expect(getSpeedUpGasLimit('0x5208', NEW_ACCOUNT_TRANSFER_GAS)).toBe(NEW_ACCOUNT_TRANSFER_GAS);
    expect(getSpeedUpGasLimit('21000', NEW_ACCOUNT_TRANSFER_GAS)).toBe(NEW_ACCOUNT_TRANSFER_GAS);
  });

  it('keeps the original limit when it is higher than the fresh estimate', () => {
    expect(getSpeedUpGasLimit('0x30d40', '21000')).toBe('0x30d40');
  });

  it('keeps the original limit when the estimate failed', () => {
    expect(getSpeedUpGasLimit('0x5208', null)).toBe('0x5208');
  });
});

describe('getSpeedUpChainId', () => {
  it("uses the pending transaction's chain, not the account's chain", () => {
    expect(getSpeedUpChainId({ fallbackChainId: 1, txChainId: 8453 })).toBe(8453);
  });

  it("falls back to the account's chain when the transaction has none", () => {
    expect(getSpeedUpChainId({ fallbackChainId: 10, txChainId: undefined })).toBe(10);
    expect(getSpeedUpChainId({ fallbackChainId: 10, txChainId: null })).toBe(10);
  });
});
