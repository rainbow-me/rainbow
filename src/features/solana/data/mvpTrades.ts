import { Contract } from '@ethersproject/contracts';
import { Wallet } from '@ethersproject/wallet';
import { getBase64Decoder } from '@solana/codecs-strings';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { getAddress, parseUnits } from 'viem';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { createDelegationPublicClient } from '@/features/delegation/utils/calls';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type SolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { isSameRouteAsset, toRouteAsset, validateSwapReview } from '@/features/solana/core/swap';
import {
  configureSolanaMvpSdk,
  isSmartWalletSettingCurrent,
  onSolanaMvpSubmission,
  syncSmartWalletSetting,
  takeRouteReviewDetails,
} from '@/features/solana/data/mvpSdk';
import { getRelayV2Transaction, trackRelayV2Swap, updateRelayV2Transaction } from '@/features/solana/data/pendingTransactions';
import { readRelayV2Status } from '@/features/solana/data/relayTransaction';
import { createSolanaRpcWithTimeout } from '@/features/solana/data/solanaRpc';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount, type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
import erc20ABI from '@/references/erc20-abi.json';
import {
  execute,
  ManagedExecutionFailedError,
  RelayExecutionStatus,
  type ExecutionStatus,
  type PreparedRouteExecution,
  type RelayExecutionId,
} from '@rainbow-me/solana-sdk';

function getSolanaRpc() {
  const rpcUrl = useBackendNetworksStore.getState().getDefaultChains()[SOLANA_CHAIN_ID]?.rpcUrls?.default.http[0];
  if (!rpcUrl) throw new Error('Solana RPC is unavailable.');
  return createSolanaRpcWithTimeout(rpcUrl);
}

function assertAccount(account: EnabledSolanaAccount): void {
  assertSolanaSource(account);
  if (getSolanaAccount(account.walletId, account.index)?.address !== account.address)
    throw new Error('Enable Solana again for this account.');
}

async function tokenBalance(owner: SolanaAddress, mint: SolanaAddress): Promise<bigint> {
  const result = await getSolanaRpc().getTokenAccountsByOwner(owner, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }).send();
  return result.value.reduce((total, item) => {
    const data = item.account.data;
    if (!('parsed' in data)) throw new Error('Unable to read token balance.');
    const info = data.parsed.info;
    if (info.owner !== owner || info.mint !== mint || !/^\d+$/.test(info.tokenAmount.amount))
      throw new Error('Invalid token balance response.');
    return total + BigInt(info.tokenAmount.amount);
  }, 0n);
}

let executing = false;
const submitted = new WeakSet<PreparedRouteExecution>();

export async function executeMvpTrade(trade: PreparedSwap): Promise<void> {
  if (executing) throw new Error('A swap is already executing.');
  if (submitted.has(trade.prepared) || getRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId))
    throw new Error('This execution was already submitted. Check its status.');
  assertAccount(trade.account);
  validateSwapReview(trade);
  executing = true;
  const begin = () => {
    assertAccount(trade.account);
    validateSwapReview(trade);
    submitted.add(trade.prepared);
  };
  const stopTrackingSubmission = onSolanaMvpSubmission(trade.prepared.executionId, () => trackRelayV2Swap(trade));
  const setSubmissionStatus = (status: RelayExecutionStatus) =>
    updateRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId, { status });
  try {
    if (trade.sourceChain === 'evm') {
      const chainId = trade.inputAsset.chainId;
      const provider = getProvider({ chainId });
      const signer = await loadWallet({ address: trade.account.sourceEvmAddress, provider });
      if (!(signer instanceof Wallet) || signer.address.toLowerCase() !== trade.account.sourceEvmAddress.toLowerCase()) {
        throw new Error('Unable to unlock the selected EVM account.');
      }
      await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
      if (!isSmartWalletSettingCurrent(getAddress(trade.account.sourceEvmAddress)))
        throw new Error('Your Smart Wallet setting changed. Review a new quote before signing.');
      begin();
      await execute.route(trade.prepared, { signer, provider, chainId });
    } else {
      const rpc = getSolanaRpc();
      await withSolanaSigner(trade.account, async signer => {
        begin();
        await execute.route(trade.prepared, {
          rpc,
          signer: {
            ...signer,
            signTransactionMessage: async request => {
              validateSwapReview(trade);
              await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
              if (!trade.prepared.review.gasless) {
                const message = getBase64Decoder().decode(request.messageBytes) as TransactionMessageBytesBase64;
                const [fee, balance] = await Promise.all([
                  rpc.getFeeForMessage(message, { commitment: 'confirmed' }).send(),
                  rpc.getBalance(trade.account.address, { commitment: 'confirmed' }).send(),
                ]);
                if (fee.value === null) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
                if (balance.value < fee.value + (trade.inputAsset.isNativeAsset ? trade.input : 0n))
                  throw new Error('Insufficient SOL for the swap and network fee.');
              }
              assertAccount(trade.account);
              validateSwapReview(trade);
              return signer.signTransactionMessage(request);
            },
          },
        });
      });
    }
    // The SDK can also finish without learning whether the relay accepted the submission; the watcher resolves the outcome.
    setSubmissionStatus(RelayExecutionStatus.Pending);
  } catch (error) {
    if (error instanceof ManagedExecutionFailedError && error.executionId === trade.prepared.executionId) {
      setSubmissionStatus(RelayExecutionStatus.Failed);
    } else if (getRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId)) {
      // The relay may have rejected the submission or only its response was lost. If this check also fails, the watcher retries.
      await checkMvpExecution(trade.account.sourceEvmAddress, trade.prepared.executionId).catch(() => undefined);
    }
    throw error;
  } finally {
    stopTrackingSubmission();
    // The shared queue retains each execution after an ambiguous submission.
    // eslint-disable-next-line require-atomic-updates -- only the operation holding this lock reaches finally
    executing = false;
  }
}

export async function checkMvpExecution(address: string, executionId: RelayExecutionId): Promise<ExecutionStatus> {
  const transaction = getRelayV2Transaction(address, executionId);
  if (!transaction) throw new Error('No execution to check.');
  const status = await readRelayV2Status(transaction);
  // Leave a confirmation to the pending-transaction watcher, which also refreshes balances, as for EVM swaps.
  if (status.status !== RelayExecutionStatus.Confirmed) updateRelayV2Transaction(address, executionId, status);
  return status;
}

async function swapAssetBalance(account: EnabledSolanaAccount, asset: SwapTokenListAsset): Promise<bigint> {
  const routeAsset = toRouteAsset(asset);
  if (routeAsset.location === 'evm') {
    const provider = getProvider({ chainId: routeAsset.chainId });
    const balance =
      routeAsset.kind === 'native'
        ? await provider.getBalance(account.sourceEvmAddress)
        : await new Contract(routeAsset.address, erc20ABI, provider).balanceOf(account.sourceEvmAddress);
    return BigInt(balance.toString());
  }
  return routeAsset.kind === 'native'
    ? (await getSolanaRpc().getBalance(account.address, { commitment: 'confirmed' }).send()).value
    : tokenBalance(account.address, routeAsset.address);
}

async function assertSwapFunds(account: EnabledSolanaAccount, asset: SwapTokenListAsset, amount: bigint): Promise<void> {
  assertAccount(account);
  if ((await swapAssetBalance(account, asset)) < amount) throw new Error(`Insufficient ${asset.symbol} for this swap.`);
  assertAccount(account);
}

export async function prepareSwapTrade(
  inputAsset: SwapTokenListAsset,
  outputAsset: SwapTokenListAsset,
  amount: string
): Promise<PreparedSwap> {
  const account = getEnabledSolanaAccount();
  const sourceAsset = toRouteAsset(inputAsset);
  const destinationAsset = toRouteAsset(outputAsset);
  if (isSameRouteAsset(sourceAsset, destinationAsset)) throw new Error('Select two different tokens.');
  const input = parseUnits(amount, inputAsset.decimals);
  configureSolanaMvpSdk();
  await assertSwapFunds(account, inputAsset, input);
  const destination =
    destinationAsset.location === 'evm'
      ? { asset: destinationAsset, recipient: getAddress(account.sourceEvmAddress) }
      : { asset: destinationAsset, recipient: account.address };
  let trade: PreparedSwap;
  if (sourceAsset.location === 'evm') {
    await syncSmartWalletSetting(getAddress(account.sourceEvmAddress));
    const prepared = await execute.prepare.route({
      account: getAddress(account.sourceEvmAddress),
      publicClient: createDelegationPublicClient(sourceAsset.chainId),
      source: { asset: sourceAsset, amount: { kind: 'exact-input', input } },
      destination,
      gasless: true,
      sponsorship: 'required',
    });
    const { willDelegate } = takeRouteReviewDetails(prepared.executionId);
    trade = { sourceChain: 'evm', account, inputAsset, outputAsset, input, prepared, networkFeeLamports: 0n, willDelegate };
  } else {
    const prepared = await execute.prepare.route({
      account: account.address,
      source: { asset: sourceAsset, amount: { kind: 'exact-input', input } },
      destination,
      sponsorship: 'required',
    });
    const { solanaMessage: message } = takeRouteReviewDetails(prepared.executionId);
    if (!message) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
    let networkFeeLamports = 0n;
    if (!prepared.review.gasless) {
      const fee = await getSolanaRpc().getFeeForMessage(message, { commitment: 'confirmed' }).send();
      if (fee.value === null) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
      networkFeeLamports = fee.value;
    }
    trade = { sourceChain: 'solana', account, inputAsset, outputAsset, input, prepared, networkFeeLamports };
  }
  assertAccount(account);
  validateSwapReview(trade);
  return trade;
}
