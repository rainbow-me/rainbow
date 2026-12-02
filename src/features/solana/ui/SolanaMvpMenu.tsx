import React, { useRef, useState } from 'react';

import { formatUnits } from 'viem';

import { ChainId } from '@/features/network/types/backendNetworks';
import { checkMvpExecution, getMvpBalances, useSolanaMvpExecutionStore } from '@/features/solana/data/mvpTrades';
import { useSolanaBalancesStore } from '@/features/solana/data/solanaBalancesStore';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { enableSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { Menu } from '@/screens/SettingsSheet/components/Menu';
import { MenuItem } from '@/screens/SettingsSheet/components/MenuItem';
import { isTerminalStatus } from '@rainbow-me/solana-sdk';

export function SolanaMvpMenu() {
  const enabled = useIsSolanaEnabled();
  return enabled ? <SolanaMvpControls /> : null;
}

function SolanaMvpControls() {
  const attempt = useSolanaMvpExecutionStore(state => state.attempt);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = async (operation: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      const pending = useSolanaMvpExecutionStore.getState().attempt;
      Alert.alert(
        'Solana test',
        `${error instanceof Error ? error.message.slice(0, 500) : 'Operation failed.'}${pending && !isTerminalStatus(pending.status) ? '\n\nUse “Check execution” before trying another swap.' : ''}`
      );
    } finally {
      // eslint-disable-next-line require-atomic-updates -- only the operation holding this lock reaches finally
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <Menu header="Solana MVP · mainnet">
      <MenuItem
        disabled={busy}
        size={60}
        testID="solana-mvp-enable"
        titleComponent={<MenuItem.Title text="Enable Solana for this account" />}
        onPress={() =>
          run(async () => {
            const account = await enableSolanaAccount();
            Alert.alert('Solana enabled', `Subaccount ${account.index}\n\n${account.address}\n\nThe displayed EVM account stays selected.`);
          })
        }
      />
      <MenuItem
        disabled={busy}
        size={60}
        testID="solana-mvp-balances"
        titleComponent={<MenuItem.Title text="Refresh Solana balances" />}
        onPress={() =>
          run(async () => {
            const balances = await getMvpBalances();
            Alert.alert(
              'Solana balances',
              `${balances.address}\n\nSOL: ${formatUnits(balances.sol, 9)}\nBONK: ${formatUnits(balances.bonk, 5)}\nUSDC: ${formatUnits(balances.usdc, 6)}`
            );
          })
        }
      />
      <MenuItem
        disabled={busy || !attempt}
        size={60}
        testID="solana-mvp-status"
        titleComponent={<MenuItem.Title text="Check execution" />}
        labelComponent={<MenuItem.Label text={busy ? 'Working…' : (attempt?.status ?? 'No test execution')} />}
        onPress={() =>
          run(async () => {
            const result = await checkMvpExecution();
            if (result.status === 'CONFIRMED')
              void useSolanaBalancesStore
                .getState()
                .fetch(undefined, { staleTime: 0 })
                .catch(() => undefined);
            const source = result.onchain?.source;
            const baseTransactions =
              source?.kind === 'evm' && source.chainId === ChainId.base
                ? `\n\nBase transactions:\n${source.hashes.map(hash => `https://basescan.org/tx/${hash}`).join('\n')}`
                : '';
            Alert.alert(
              'Execution status',
              `${result.status}\n\nExecution ID: ${result.executionId}${baseTransactions}\n\nSource: ${attempt?.account.sourceEvmAddress}\nSolana: ${attempt?.account.address}${result.error ? `\n\n${result.error.message ?? result.error.code}` : ''}`
            );
          })
        }
      />
    </Menu>
  );
}
