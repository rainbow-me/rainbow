const BACKEND_NETWORKS_QUERY = `
  query getNetworks($device: Device!, $includeTestnets: Boolean!, $includeSolana: Boolean!) {
    networks(device: $device, includeTestnets: $includeTestnets, includeSolana: $includeSolana) {
      id
      name
      label
      colors {
        light
        dark
      }
      icons {
        badgeURL
      }
      internal
      testnet
      opStack
      defaultExplorer {
        url
        label
        transactionURL
        tokenURL
      }
      defaultRPC {
        enabledDevices
        url
      }
      gasUnits {
        basic {
          approval
          swap
          swapPermit
          eoaTransfer
          tokenTransfer
        }
        wrapped {
          wrap
          unwrap
        }
      }
      nativeAsset {
        address
        name
        symbol
        decimals
        iconURL
        colors {
          primary
          fallback
          shadow
        }
      }
      nativeWrappedAsset {
        address
        name
        symbol
        decimals
        iconURL
        colors {
          primary
          fallback
          shadow
        }
      }
      enabledServices {
        meteorology {
          enabled
        }
        notifications {
          enabled
        }
        swap {
          enabled
          swap
          swapExactOutput
          bridge
          bridgeExactOutput
        }
        addys {
          approvals
          transactions
          assets
          positions
          interactionsWith
        }
        tokenSearch {
          enabled
        }
        nftProxy {
          enabled
        }
        sponsorship {
          enabled
        }
        simulation {
          enabled
          bulk
        }
        launcher {
          v1 {
            enabled
            contractAddress
          }
        }
      }
    }
  }
`;

module.exports = {
  BACKEND_NETWORKS_QUERY,
};
