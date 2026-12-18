import React, { memo } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';

import { type Address } from 'viem';

import { Box, Text } from '@/design-system';
import { type ChainId } from '@/features/network/types/backendNetworks';
import * as i18n from '@/languages';

import { useWillExecuteDelegation } from '../utils/willDelegate';

type SmartWalletActivationCalloutProps = {
  style?: StyleProp<ViewStyle>;
} & ({ address: Address; chainId: ChainId } | { willDelegate: boolean });

/** Renders the existing activation disclosure from the execution path's decision. */
export const SmartWalletActivationCallout = memo(function SmartWalletActivationCallout(props: SmartWalletActivationCalloutProps) {
  if ('address' in props) return <AccountActivationCallout address={props.address} chainId={props.chainId} style={props.style} />;
  if (!props.willDelegate) return null;
  const { style } = props;

  return (
    <Box alignItems="center" justifyContent="center" style={style}>
      <Text align="center" color="labelQuinary" size="11pt" weight="heavy">
        {i18n.t(i18n.l.wallet.delegations.will_delegate_callout)}
      </Text>
    </Box>
  );
});

function AccountActivationCallout({ address, chainId, style }: { address: Address; chainId: ChainId; style?: StyleProp<ViewStyle> }) {
  const willDelegate = useWillExecuteDelegation(address, chainId);
  return <SmartWalletActivationCallout willDelegate={willDelegate} style={style} />;
}
