import React from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { useDiscoverScreenContext } from '@/components/Discover/DiscoverScreenContext';
import { DiscoverSearchInput } from '@/components/Discover/DiscoverSearchInput';
import { Box, Inline, Text } from '@/design-system';
import { DISCOVER_HEADER_HEIGHT } from '@/features/discover/components/DiscoverHeader';
import {
  useDiscoverSearchChainId,
  useDiscoverSearchChainIds,
  useDiscoverSearchQueryStore,
} from '@/features/discover/stores/discoverSearchQueryStore';
import { NetworkSelectorButton } from '@/features/network/components/NetworkSelectorButton';
import { useTokenSearchV2EnabledStore } from '@/features/token-search/data/tokenSearch';
import useDelayedValueWithLayoutAnimation from '@/hooks/useDelayedValueWithLayoutAnimation';
import * as i18n from '@/languages';
import { useTheme } from '@/theme/ThemeContext';
import { deviceUtils } from '@/utils/deviceUtils';

import { NAVBAR_HORIZONTAL_INSET } from '../navbar/Navbar';

export function DiscoverSearchBar() {
  const { colors } = useTheme();
  const { onTapSearch, cancelSearch } = useDiscoverScreenContext();
  const isSearching = useDiscoverSearchQueryStore(state => state.isSearching);
  const selectedChainId = useDiscoverSearchChainId();
  const allowedNetworks = useDiscoverSearchChainIds();
  const tokenSearchV2 = useTokenSearchV2EnabledStore();
  const delayedShowSearch = useDelayedValueWithLayoutAnimation(isSearching);

  return (
    <Box
      height={{ custom: DISCOVER_HEADER_HEIGHT }}
      width="full"
      justifyContent="center"
      paddingHorizontal={{ custom: NAVBAR_HORIZONTAL_INSET }}
    >
      <Inline alignVertical="center" space={'16px'}>
        <Box justifyContent="center" style={{ flex: 1 }}>
          <DiscoverSearchInput
            clearTextOnFocus={false}
            isDiscover
            onFocus={onTapSearch}
            placeholderText={
              tokenSearchV2
                ? i18n.t(i18n.l.discover.search.search)
                : deviceUtils.isNarrowPhone
                  ? i18n.t(i18n.l.discover.search.search_ethereum_short)
                  : i18n.t(i18n.l.discover.search.search_ethereum)
            }
            testID="discover-search"
          />
        </Box>
        {isSearching && tokenSearchV2 && (
          <NetworkSelectorButton
            goBackOnSelect
            selectedChainId={selectedChainId}
            allowedNetworks={allowedNetworks}
            onSelectChain={chainId => useDiscoverSearchQueryStore.setState({ selectedChainId: chainId })}
          />
        )}
        <ButtonPressAnimation onPress={cancelSearch} testID="done-button">
          {delayedShowSearch && (
            <Text color={{ custom: colors.appleBlue }} size="17pt" weight="semibold">
              {i18n.t(i18n.l.button.done)}
            </Text>
          )}
        </ButtonPressAnimation>
      </Inline>
    </Box>
  );
}
