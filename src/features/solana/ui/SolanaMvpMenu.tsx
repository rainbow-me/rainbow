import React, { useRef, useState } from 'react';

import { ChainId } from '@/features/network/types/backendNetworks';
import { checkMvpExecution } from '@/features/solana/data/mvpTrades';
import { isRelayV2Transaction } from '@/features/solana/data/relayTransaction';
import { useSolanaBalancesStore } from '@/features/solana/data/solanaBalancesStore';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { enableSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { Menu } from '@/screens/SettingsSheet/components/Menu';
import { MenuItem } from '@/screens/SettingsSheet/components/MenuItem';
import { usePendingTransactionsStore } from '@/state/pendingTransactions';
import { useAccountAddress } from '@/state/wallets/walletsStore';
import { shallowEqual } from '@/worklets/comparisons';

export function SolanaMvpMenu() {
  const enabled = useIsSolanaEnabled();
  return enabled ? <SolanaMvpControls /> : null;
}

function SolanaMvpControls() {
  const address = useAccountAddress();
  const transactions = usePendingTransactionsStore(
    state => state.getTransactionsInReverseOrder(address).filter(isRelayV2Transaction),
    shallowEqual
  );
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = async (operation: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      Alert.alert('Solana test', error instanceof Error ? error.message.slice(0, 500) : 'Operation failed.');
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
      {transactions.map(transaction => (
        <MenuItem
          key={transaction.relayExecutionId}
          disabled={busy}
          size={60}
          testID={`solana-mvp-status-${transaction.relayExecutionId}`}
          titleComponent={<MenuItem.Title text="Check execution" />}
          labelComponent={<MenuItem.Label text={busy ? 'Working…' : transaction.relayV2.status} />}
          onPress={() =>
            run(async () => {
              const result = await checkMvpExecution(address, transaction.relayExecutionId);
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
                `${result.status}\n\nExecution ID: ${result.executionId}${baseTransactions}\n\nSource: ${transaction.from}\nSolana: ${transaction.to}${result.error ? `\n\n${result.error.message ?? result.error.code}` : ''}`
              );
            })
          }
        />
      ))}
    </Menu>
  );
}
