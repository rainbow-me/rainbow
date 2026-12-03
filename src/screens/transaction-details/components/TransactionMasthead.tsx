// @refresh reset

import React, { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTiming } from 'react-native-redash';
import { useSelector } from 'react-redux';
import { getAddress, isAddress, type Address } from 'viem';

import rainbowIcon from '@/assets/rainbow-icon-circle.png';
import smartWalletIcon from '@/assets/smartWalletIcon.png';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { ContactAvatar } from '@/components/contacts';
import ImageAvatar from '@/components/contacts/ImageAvatar';
import { ImgixImage } from '@/components/images';
import RowWithMargins from '@/components/layout/RowWithMargins';
import { Bleed, Box, Columns, Cover, Row, Rows, Separator, Stack, Text, type TextProps } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { type ParsedAddressAsset } from '@/entities/tokens';
import { TransactionStatus, type RainbowTransaction } from '@/entities/transactions';
import { formatAddressForDisplay } from '@/features/address/core/formatAddress';
import { convertAmountAndPriceToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { getDelegationContractAddress, isRainbowDelegated } from '@/features/delegation/utils/status';
import { useEnsImageStore } from '@/features/ens/data/stores/imageStore';
import { useEnsNameStore } from '@/features/ens/data/useEnsNameStore';
import { ChainImage } from '@/features/network/components/ChainImage';
import { ChainId } from '@/features/network/types/backendNetworks';
import styled from '@/framework/ui/styled-thing';
import { removeFirstEmojiFromString, returnStringFirstEmoji } from '@/helpers/emojiHandler';
import { checkForPendingSwap } from '@/helpers/transactions';
import { convertAmountToBalanceDisplay, convertRawAmountToDecimalFormat, handleSignificantDecimals } from '@/helpers/utilities';
import useContacts from '@/hooks/useContacts';
import { usePersistentDominantColorFromImage } from '@/hooks/usePersistentDominantColorFromImage';
import usePrevious from '@/hooks/usePrevious';
import useUserAccounts from '@/hooks/useUserAccounts';
import * as i18n from '@/languages';
import { type AppState } from '@/redux/store';
import { useAccountAddress } from '@/state/wallets/walletsStore';
import { position } from '@/styles';
import { useTheme, type ThemeContextProps } from '@/theme/ThemeContext';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';
import { addressHashedColorIndex, addressHashedEmoji } from '@/utils/profileUtils';
import { safeSum } from '@/utils/safeSum';
import { useDelegations } from '@rainbow-me/sdk';

const TransactionMastheadHeight = Platform.OS === 'android' ? 153 : 135;

const Container = styled(Box).attrs({
  direction: 'column',
})({
  borderRadius: 30,
  flex: 1,
  paddingHorizontal: 20,
  height: TransactionMastheadHeight,
  overflow: 'hidden',
  zIndex: 0,
  ...(Platform.OS === 'android' ? { paddingTop: 4 } : {}),
  justifyContent: 'center',
  alitnItems: 'center',
});

const Gradient = styled(Box).attrs(({ theme: { colors }, color }: { theme: ThemeContextProps; color: string }) => ({
  backgroundColor: opacity(color, 0.08),
}))({
  ...position.coverAsObject,
});

function CurrencyTile({
  contactAddress,
  title,
  subtitle,
  address = '',
  asset,
  showAsset,
  image,
  fallback,
  chainId,
  onAddressCopied,
}: {
  asset?: ParsedAddressAsset;
  showAsset?: boolean;
  contactAddress?: string;
  title?: string;
  subtitle?: string;
  image?: string | number;
  fallback?: string;
  address?: string;
  chainId?: ChainId;
  onAddressCopied: () => void;
}) {
  const accountAddress = useAccountAddress();
  const theme = useTheme();
  const { contacts } = useContacts();

  const { userAccounts, watchedAccounts } = useUserAccounts();
  const addressContact = address ? contacts[address] : undefined;
  const addressAccount = useMemo(() => {
    if (!address) {
      return undefined;
    } else {
      return (
        userAccounts.find(account => isLowerCaseMatch(account.address, address)) ??
        watchedAccounts.find(account => isLowerCaseMatch(account.address, address))
      );
    }
  }, [address, userAccounts, watchedAccounts]);

  const formattedAddress = formatAddressForDisplay(address, 4, 6);
  const [imageLoaded, setImageLoaded] = useState(!!addressAccount?.image);

  const accountEmoji = useMemo(() => returnStringFirstEmoji(addressAccount?.label), [addressAccount]);
  const accountName = useMemo(() => removeFirstEmojiFromString(addressAccount?.label), [addressAccount?.label]);
  const shouldResolveName = !!address && isAddress(address) && !addressContact?.nickname && !accountName;
  const fetchedEnsName = useEnsNameStore(s => s.get(shouldResolveName ? getAddress(address) : undefined));
  const imageName = fetchedEnsName ?? addressContact?.ens;
  const shouldLoadImage = !addressAccount?.image && !!imageName;
  const fetchedEnsImage = useEnsImageStore(s => s.get(shouldLoadImage ? { name: imageName, field: 'avatar' } : undefined));
  const avatarColor =
    addressAccount?.color ?? addressContact?.color ?? theme.colors.avatarBackgrounds[addressHashedColorIndex(address) || 1];
  const emoji = accountEmoji || addressHashedEmoji(address);

  const name = accountName || fetchedEnsName || addressContact?.nickname || addressContact?.ens || formattedAddress;

  if (accountAddress?.toLowerCase() === address?.toLowerCase() && !showAsset && !title) {
    title = i18n.t(i18n.l.transaction_details.you);
  }

  const shouldShowAddress = (!name.includes('...') || name === i18n.t(i18n.l.transaction_details.you)) && !showAsset;
  const imageUrl = fetchedEnsImage ?? addressAccount?.image ?? undefined;
  const ensAvatarSharedValue = useTiming(!!image || (!!imageUrl && imageLoaded), {
    duration: image || addressAccount?.image ? 0 : 420,
  });

  const colorForAsset = usePersistentDominantColorFromImage(showAsset ? asset?.icon_url : imageUrl) || avatarColor;

  const colorToUse = colorForAsset;

  const emojiAvatarAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ensAvatarSharedValue.value, [0, 1], [1, 0]),
  }));
  const ensAvatarAnimatedStyle = useAnimatedStyle(() => ({
    opacity: ensAvatarSharedValue.value,
  }));

  const onImageLoad = () => {
    setImageLoaded(true);
  };

  return (
    <Container>
      <Gradient color={colorToUse} />
      <Rows alignHorizontal="center" alignVertical="center" space="10px">
        <Row height="content">
          <Box>
            {showAsset ? (
              <RainbowCoinIcon
                chainId={asset?.chainId || ChainId.mainnet}
                color={asset?.colors?.primary || asset?.colors?.fallback || undefined}
                icon={asset?.icon_url}
                symbol={asset?.symbol || ''}
              />
            ) : typeof image === 'number' ? (
              <Box style={{ height: 40 }}>
                <ImgixImage size={40} source={image} style={{ width: 40, height: 40 }} />
                <ChainImage
                  badgeXPosition={-10}
                  chainId={chainId || ChainId.mainnet}
                  showBadge={!!chainId && chainId !== ChainId.mainnet}
                />
              </Box>
            ) : (
              <>
                <Animated.View style={ensAvatarAnimatedStyle}>
                  {/* add coin icon*/}
                  <ImageAvatar
                    image={image || imageUrl}
                    size="medium"
                    // @ts-expect-error JS component
                    onLoad={onImageLoad}
                  />
                </Animated.View>
                <Cover>
                  <Animated.View style={emojiAvatarAnimatedStyle}>
                    <ContactAvatar color={colorToUse} size="medium" value={emoji} />
                  </Animated.View>
                </Cover>
              </>
            )}
          </Box>
        </Row>
        <Row height="content">
          <Box width="full">
            <Rows space={'10px'}>
              <Row height="content">
                <Box
                  alignItems="center"
                  justifyContent="center"
                  marginTop={Platform.OS === 'android' ? '-6px' : { custom: 0 }}
                  width="full"
                >
                  <AnimatedText
                    size="16px / 22px (Deprecated)"
                    color="label"
                    weight="semibold"
                    align="center"
                    text={title || name}
                    loadedText={title || fetchedEnsName || undefined}
                  />
                </Box>
              </Row>
              <Row height="content">
                <Box
                  alignItems="center"
                  justifyContent="center"
                  marginTop={Platform.OS === 'android' ? '-6px' : { custom: 0 }}
                  width="full"
                >
                  <AnimatedText
                    size="14px / 19px (Deprecated)"
                    color="labelSecondary"
                    weight="semibold"
                    align="center"
                    text={shouldShowAddress ? formattedAddress : subtitle || ''}
                    loadedText={shouldShowAddress ? formattedAddress : subtitle}
                  />
                </Box>
              </Row>
            </Rows>
          </Box>
        </Row>
      </Rows>
    </Container>
  );
}

type AnimatedTextProps = Omit<TextProps, 'children'> & {
  text: string;
  loadedText: string | undefined;
};
const AnimatedText = ({ text, loadedText, size, weight, color, align, ...props }: AnimatedTextProps) => {
  const previousLoadedText = usePrevious(loadedText);
  const loadedTextValue = useSharedValue(0);

  useEffect(() => {
    const shouldAnimate = Boolean(loadedText) && !previousLoadedText;
    loadedTextValue.value = withTiming(loadedText ? 1 : 0, {
      duration: shouldAnimate ? 420 : 0,
      easing: Easing.linear,
    });
  }, [loadedText, previousLoadedText, loadedTextValue]);

  const textStyle = useAnimatedStyle(() => ({
    opacity: interpolate(loadedTextValue.value, [0, 0.5, 1], [1, 0, 0]),
  }));
  const loadedTextStyle = useAnimatedStyle(() => ({
    opacity: interpolate(loadedTextValue.value, [0, 0.5, 1], [0, 0, 1]),
  }));

  return (
    <Box>
      <Animated.View style={textStyle}>
        <Text color={color} size={size} weight={weight} align={align} numberOfLines={1}>
          {text}
        </Text>
      </Animated.View>
      <Cover>
        <Animated.View style={loadedTextStyle}>
          <Text color={color} size={size} weight={weight} align={align} numberOfLines={1}>
            {loadedText}
          </Text>
        </Animated.View>
      </Cover>
    </Box>
  );
};
const DoubleChevron = () => (
  <Cover alignHorizontal="center" alignVertical="center">
    <RowWithMargins margin={0}>
      <Text color="secondary60 (Deprecated)" size="16px / 22px (Deprecated)" weight="semibold">
        􀯻
      </Text>
      <Bleed left="6px">
        <Text color="secondary40 (Deprecated)" size="16px / 22px (Deprecated)" weight="semibold">
          􀯻
        </Text>
      </Bleed>
    </RowWithMargins>
  </Cover>
);

export function TransactionMasthead({ transaction }: { transaction: RainbowTransaction }) {
  const nativeCurrency = useSelector((state: AppState) => state.settings.nativeCurrency);

  const isPendingSwap = checkForPendingSwap(transaction);

  const inputAsset = useMemo(() => {
    const inChanges = transaction?.changes?.filter(a => a?.direction === 'in') ?? [];
    const change = inChanges[0];

    if (!change?.asset) return undefined;

    // NOTE: For pending transactions let's use the change value
    // since the balance hasn't been updated yet.
    if (isPendingSwap) {
      const decimals = typeof change.asset.decimals === 'number' ? change.asset.decimals : 18;
      const totalValue = safeSum(inChanges, change => change?.value);
      const valueDisplay = `${handleSignificantDecimals(convertRawAmountToDecimalFormat(totalValue.toString(), decimals), decimals)} ${change?.asset.symbol}`;
      return {
        valueDisplay,
        nativeDisplay: change?.asset.price?.value
          ? convertAmountAndPriceToNativeDisplay(
              convertRawAmountToDecimalFormat(totalValue.toString(), decimals),
              change?.asset.price?.value || '0',
              nativeCurrency
            )?.display
          : '-',
        ...change.asset,
      };
    }

    // shortcut: v2 status has no actual fills; show unavailable amounts until Solana history is supported.
    if (transaction.relayV2 && change.asset.balance?.amount === undefined) {
      return { ...change.asset, valueDisplay: `— ${change.asset.symbol}`, nativeDisplay: '-' };
    }

    const totalBalance = safeSum(inChanges, change => change?.asset.balance?.amount).toString();

    return {
      valueDisplay: convertAmountToBalanceDisplay(totalBalance, change.asset),
      nativeDisplay: change.asset.price?.value
        ? convertAmountAndPriceToNativeDisplay(totalBalance, change.asset.price?.value || '0', nativeCurrency)?.display
        : '-',
      ...change.asset,
    };
  }, [isPendingSwap, nativeCurrency, transaction?.changes, transaction.relayV2]);

  const outputAsset = useMemo(() => {
    const outChanges = transaction?.changes?.filter(a => a?.direction === 'out') ?? [];
    const change = outChanges[0];

    if (!change?.asset) return undefined;

    // The exact input is known for confirmed v2 swaps even without indexed balance changes.
    if (
      isPendingSwap ||
      (transaction.relayV2 && transaction.status === TransactionStatus.confirmed && change.asset.balance?.amount === undefined)
    ) {
      const decimals = typeof change?.asset.decimals === 'number' ? change?.asset.decimals : 18;
      const totalValue = safeSum(outChanges, change => change?.value);
      const outAssetValueDisplay = `${handleSignificantDecimals(convertRawAmountToDecimalFormat(totalValue.toString(), decimals), decimals)} ${change.asset.symbol}`;
      return {
        valueDisplay: outAssetValueDisplay,
        nativeDisplay: change?.asset.price?.value
          ? convertAmountAndPriceToNativeDisplay(
              convertRawAmountToDecimalFormat(totalValue.toString(), decimals),
              change?.asset.price?.value || '0',
              nativeCurrency
            )?.display
          : '-',
        ...change?.asset,
      };
    }

    if (transaction.relayV2 && change.asset.balance?.amount === undefined) {
      return { ...change.asset, valueDisplay: `— ${change.asset.symbol}`, nativeDisplay: '-' };
    }

    const totalBalance = safeSum(outChanges, change => change?.asset.balance?.amount).toString();

    return {
      image: change.asset.icon_url || '',
      valueDisplay: convertAmountToBalanceDisplay(totalBalance, change.asset),
      nativeDisplay: change.asset.price?.value
        ? convertAmountAndPriceToNativeDisplay(totalBalance, change.asset?.price?.value || '0', nativeCurrency)?.display
        : '-',
      ...change.asset,
    };
  }, [isPendingSwap, nativeCurrency, transaction?.changes, transaction.relayV2, transaction.status]);

  const accountAddress = useAccountAddress();
  const delegations = useDelegations(accountAddress as Address);
  const delegation = useMemo(() => {
    if (transaction.type !== 'delegate' && transaction.type !== 'revoke_delegation') return undefined;
    return delegations?.find(d => d.chainId === transaction.chainId);
  }, [delegations, transaction.chainId, transaction.type]);
  const delegationContract = getDelegationContractAddress(delegation) || transaction.to || undefined;
  const isRainbowDelegation = isRainbowDelegated(delegation);

  const contractImage = transaction?.contract?.iconUrl;
  const contractName = transaction?.contract?.name;

  // if its a mint then we want to show the mint contract first
  const toAddress = (transaction.type === 'mint' ? transaction?.from : transaction?.to) || undefined;
  const fromAddress = (transaction.type === 'mint' ? transaction?.to : transaction?.from) || undefined;

  const getRightMasteadData = (): { title?: string; subtitle?: string; image?: string | number; chainId?: ChainId; address?: string } => {
    if (transaction.type === 'swap') {
      return {
        title: inputAsset?.valueDisplay,
        subtitle: inputAsset?.nativeDisplay,
      };
    }
    if (transaction.type === 'approve') {
      return {
        title: transaction.asset?.name,
        subtitle: transaction.to ? formatAddressForDisplay(transaction.to, 4, 6) : undefined,
      };
    }
    if (transaction.type === 'contract_interaction') {
      return {
        title: contractName,
        subtitle: transaction?.from || '',
        image: contractImage,
      };
    }
    if (transaction.type === 'delegate' || transaction.type === 'revoke_delegation') {
      return {
        title: isRainbowDelegation
          ? i18n.t(i18n.l.transaction_details.smart_account)
          : delegation?.currentContractName || i18n.t(i18n.l.transaction_details.smart_account),
        subtitle: delegationContract ? formatAddressForDisplay(delegationContract, 4, 6) : undefined,
        image: isRainbowDelegation ? rainbowIcon : smartWalletIcon,
        chainId: transaction.chainId,
        address: delegationContract,
      };
    }

    return {
      title: undefined,
      subtitle: undefined,
      image: undefined,
    };
  };

  const getLeftMasteadData = (): { title?: string; subtitle?: string; image?: string } => {
    if (transaction.type === 'swap') {
      return {
        title: outputAsset?.valueDisplay,
        subtitle: outputAsset?.nativeDisplay,
      };
    }
    return {
      title: undefined,
      subtitle: undefined,
      image: undefined,
    };
  };

  const leftMasteadData = getLeftMasteadData();
  const rightMasteadData = getRightMasteadData();

  return (
    <Stack space="19px (Deprecated)">
      <Separator color="divider40 (Deprecated)" thickness={2} />

      <Box alignItems="center" width={'full'}>
        <Columns space={{ custom: 9 }}>
          <CurrencyTile
            address={fromAddress}
            title={leftMasteadData?.title}
            subtitle={leftMasteadData?.subtitle}
            image={leftMasteadData?.image}
            asset={outputAsset}
            showAsset={transaction.type === 'swap' || transaction.type === 'bridge'}
            fallback={transaction?.asset?.symbol}
            onAddressCopied={() => {}}
          />

          <CurrencyTile
            address={rightMasteadData?.address || toAddress}
            asset={transaction.type === 'approve' ? (transaction.asset as ParsedAddressAsset | undefined) : inputAsset}
            showAsset={transaction.type === 'swap' || transaction.type === 'bridge' || transaction.type === 'approve'}
            title={rightMasteadData?.title}
            subtitle={rightMasteadData?.subtitle}
            image={rightMasteadData?.image}
            chainId={rightMasteadData?.chainId}
            fallback={transaction?.asset?.symbol}
            onAddressCopied={() => {}}
          />
        </Columns>

        <Box
          background="body (Deprecated)"
          borderRadius={16}
          height={{ custom: 32 }}
          shadow="21px light (Deprecated)"
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            position: 'absolute',
            transform: [{ translateX: 0 }, { translateY: 50 }],
          }}
          width={{ custom: 32 }}
        >
          <DoubleChevron />
        </Box>
      </Box>
      <Separator color="divider40 (Deprecated)" thickness={2} />
    </Stack>
  );
}
