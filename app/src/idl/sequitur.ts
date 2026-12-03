/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/sequitur.json`.
 */
export type Sequitur = {
  "address": "7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp",
  "metadata": {
    "name": "sequitur",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Sequitur — Conditional Prediction Markets & Causality Layer on Solana pm-AMM"
  },
  "instructions": [
    {
      "name": "createConditionalPair",
      "docs": [
        "Link Event A, B|A=YES, B|A=NO (and optional standalone B) pm-AMM markets into a Causal Pair."
      ],
      "discriminator": [
        226,
        208,
        206,
        227,
        215,
        164,
        97,
        123
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "registry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  113,
                  117,
                  105,
                  116,
                  117,
                  114,
                  95,
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "pair",
          "writable": true
        },
        {
          "name": "marketA",
          "docs": [
            "Base Event A pm-AMM market (collateral = USDC/USDG)."
          ]
        },
        {
          "name": "marketBGivenA",
          "docs": [
            "Conditional market B | A=YES (collateral = market_a.yes_mint)."
          ]
        },
        {
          "name": "marketBGivenNotA",
          "docs": [
            "Conditional market B | A=NO (collateral = market_a.no_mint)."
          ]
        },
        {
          "name": "marketBUnconditional",
          "docs": [
            "Optional standalone Market B (collateral = USDC/USDG) for Bayes arbitrage comparison."
          ],
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "eventATitle",
          "type": "string"
        },
        {
          "name": "eventBTitle",
          "type": "string"
        },
        {
          "name": "category",
          "type": "string"
        }
      ]
    },
    {
      "name": "initializeRegistry",
      "docs": [
        "Initialize the global Sequitur pair registry."
      ],
      "discriminator": [
        189,
        181,
        20,
        17,
        174,
        57,
        249,
        59
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "registry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  113,
                  117,
                  105,
                  116,
                  117,
                  114,
                  95,
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "redeemConditionalWin",
      "docs": [
        "One-click redemption across both resolved Market B|condition and Market A directly into USDC."
      ],
      "discriminator": [
        178,
        234,
        163,
        52,
        48,
        238,
        210,
        39
      ],
      "accounts": [
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "pair"
        },
        {
          "name": "marketA"
        },
        {
          "name": "poolA",
          "writable": true
        },
        {
          "name": "aCollateralReserve",
          "writable": true
        },
        {
          "name": "aYesReserve"
        },
        {
          "name": "aNoReserve"
        },
        {
          "name": "aYesMint",
          "writable": true
        },
        {
          "name": "aNoMint",
          "writable": true
        },
        {
          "name": "userUsdc",
          "writable": true
        },
        {
          "name": "userAYes",
          "writable": true
        },
        {
          "name": "userANo",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "marketB"
        },
        {
          "name": "poolB",
          "writable": true
        },
        {
          "name": "bCollateralReserve",
          "writable": true
        },
        {
          "name": "bYesReserve"
        },
        {
          "name": "bNoReserve"
        },
        {
          "name": "bYesMint",
          "writable": true
        },
        {
          "name": "bNoMint",
          "writable": true
        },
        {
          "name": "userBYes",
          "writable": true
        },
        {
          "name": "userBNo",
          "writable": true
        },
        {
          "name": "pmAmmProgram",
          "address": "JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "collateralTokenProgram"
        }
      ],
      "args": [
        {
          "name": "conditionYes",
          "type": "bool"
        }
      ]
    },
    {
      "name": "tradeIfThen",
      "docs": [
        "Protected IF A -> THEN B bet: splits USDC into A_YES + A_NO, keeps the refund leg,",
        "and deploys the active conditional leg into Market B|condition in one atomic tx."
      ],
      "discriminator": [
        160,
        189,
        185,
        134,
        176,
        16,
        61,
        158
      ],
      "accounts": [
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "pair",
          "writable": true
        },
        {
          "name": "marketA"
        },
        {
          "name": "poolA",
          "writable": true
        },
        {
          "name": "aCollateralReserve",
          "writable": true
        },
        {
          "name": "aYesMint",
          "writable": true
        },
        {
          "name": "aNoMint",
          "writable": true
        },
        {
          "name": "userUsdc",
          "writable": true
        },
        {
          "name": "userAYes",
          "writable": true
        },
        {
          "name": "userANo",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "marketB"
        },
        {
          "name": "poolB",
          "writable": true
        },
        {
          "name": "bCollateralReserve",
          "writable": true
        },
        {
          "name": "bYesReserve",
          "writable": true
        },
        {
          "name": "bNoReserve",
          "writable": true
        },
        {
          "name": "bYesMint",
          "writable": true
        },
        {
          "name": "bNoMint",
          "writable": true
        },
        {
          "name": "userBYes",
          "writable": true
        },
        {
          "name": "userBNo",
          "writable": true
        },
        {
          "name": "pmAmmProgram",
          "address": "JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "collateralTokenProgram"
        }
      ],
      "args": [
        {
          "name": "amountUsdc",
          "type": "u64"
        },
        {
          "name": "conditionYes",
          "type": "bool"
        },
        {
          "name": "targetBYes",
          "type": "bool"
        },
        {
          "name": "minBOut",
          "type": "u64"
        }
      ]
    },
    {
      "name": "tradeParlay",
      "docs": [
        "Correlated Parlay (A AND B) priced at P(A)*P(B|A): converts both A legs into the chosen A branch",
        "and deploys 100% into Market B|condition in one atomic tx."
      ],
      "discriminator": [
        183,
        127,
        19,
        38,
        162,
        177,
        160,
        13
      ],
      "accounts": [
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "pair",
          "writable": true
        },
        {
          "name": "marketA"
        },
        {
          "name": "poolA",
          "writable": true
        },
        {
          "name": "aCollateralReserve",
          "writable": true
        },
        {
          "name": "aYesReserve",
          "writable": true
        },
        {
          "name": "aNoReserve",
          "writable": true
        },
        {
          "name": "aYesMint",
          "writable": true
        },
        {
          "name": "aNoMint",
          "writable": true
        },
        {
          "name": "userUsdc",
          "writable": true
        },
        {
          "name": "userAYes",
          "writable": true
        },
        {
          "name": "userANo",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "marketB"
        },
        {
          "name": "poolB",
          "writable": true
        },
        {
          "name": "bCollateralReserve",
          "writable": true
        },
        {
          "name": "bYesReserve",
          "writable": true
        },
        {
          "name": "bNoReserve",
          "writable": true
        },
        {
          "name": "bYesMint",
          "writable": true
        },
        {
          "name": "bNoMint",
          "writable": true
        },
        {
          "name": "userBYes",
          "writable": true
        },
        {
          "name": "userBNo",
          "writable": true
        },
        {
          "name": "pmAmmProgram",
          "address": "JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "collateralTokenProgram"
        }
      ],
      "args": [
        {
          "name": "amountUsdc",
          "type": "u64"
        },
        {
          "name": "conditionYes",
          "type": "bool"
        },
        {
          "name": "targetBYes",
          "type": "bool"
        },
        {
          "name": "minAOut",
          "type": "u64"
        },
        {
          "name": "minBOut",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "conditionalPair",
      "discriminator": [
        127,
        148,
        221,
        32,
        51,
        89,
        76,
        175
      ]
    },
    {
      "name": "market",
      "discriminator": [
        219,
        190,
        213,
        55,
        0,
        227,
        198,
        154
      ]
    },
    {
      "name": "pool",
      "discriminator": [
        241,
        154,
        109,
        4,
        17,
        177,
        109,
        188
      ]
    },
    {
      "name": "sequiturRegistry",
      "discriminator": [
        250,
        6,
        173,
        80,
        103,
        255,
        148,
        96
      ]
    }
  ],
  "events": [
    {
      "name": "conditionalTradeExecuted",
      "discriminator": [
        27,
        81,
        156,
        227,
        113,
        165,
        178,
        176
      ]
    },
    {
      "name": "conditionalWinRedeemed",
      "discriminator": [
        113,
        231,
        50,
        163,
        251,
        215,
        114,
        117
      ]
    },
    {
      "name": "pairCreated",
      "discriminator": [
        173,
        73,
        77,
        43,
        235,
        157,
        56,
        30
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "mathOverflow",
      "msg": "Math overflow"
    },
    {
      "code": 6001,
      "name": "zeroAmount",
      "msg": "Zero trade amount not allowed"
    },
    {
      "code": 6002,
      "name": "stringTooLong",
      "msg": "Title or category exceeds maximum length"
    },
    {
      "code": 6003,
      "name": "duplicateMarkets",
      "msg": "Conditional markets must be distinct"
    },
    {
      "code": 6004,
      "name": "invalidBranchACollateral",
      "msg": "Market B|A collateral must equal Market A YES mint"
    },
    {
      "code": 6005,
      "name": "invalidBranchNotACollateral",
      "msg": "Market B|not-A collateral must equal Market A NO mint"
    },
    {
      "code": 6006,
      "name": "invalidUnconditionalCollateral",
      "msg": "Unconditional Market B collateral must equal Market A collateral"
    },
    {
      "code": 6007,
      "name": "branchMarketMismatch",
      "msg": "Provided conditional market does not match chosen branch"
    },
    {
      "code": 6008,
      "name": "conditionAlreadyResolved",
      "msg": "Condition market A has already resolved"
    },
    {
      "code": 6009,
      "name": "zeroOutput",
      "msg": "Swap produced zero output"
    },
    {
      "code": 6010,
      "name": "unauthorized",
      "msg": "Unauthorized authority"
    },
    {
      "code": 6011,
      "name": "slippageExceeded",
      "msg": "Output below the trader's minimum (slippage)"
    }
  ],
  "types": [
    {
      "name": "conditionalPair",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "collateralMint",
            "type": "pubkey"
          },
          {
            "name": "marketA",
            "type": "pubkey"
          },
          {
            "name": "marketBGivenA",
            "type": "pubkey"
          },
          {
            "name": "marketBGivenNotA",
            "type": "pubkey"
          },
          {
            "name": "marketBUnconditional",
            "docs": [
              "Optional standalone Market B (collateral = USDC) for Bayes arbitrage detection."
            ],
            "type": "pubkey"
          },
          {
            "name": "totalProtectedVolume",
            "type": "u64"
          },
          {
            "name": "totalParlayVolume",
            "type": "u64"
          },
          {
            "name": "tradeCount",
            "type": "u64"
          },
          {
            "name": "eventATitle",
            "type": "string"
          },
          {
            "name": "eventBTitle",
            "type": "string"
          },
          {
            "name": "category",
            "type": "string"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "conditionalTradeExecuted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "trader",
            "type": "pubkey"
          },
          {
            "name": "mode",
            "docs": [
              "0 = protected IF -> THEN (auto-refund), 1 = correlated parlay (A AND B)"
            ],
            "type": "u8"
          },
          {
            "name": "conditionYes",
            "type": "bool"
          },
          {
            "name": "targetBYes",
            "type": "bool"
          },
          {
            "name": "amountUsdc",
            "type": "u64"
          },
          {
            "name": "refundTokensKept",
            "type": "u64"
          },
          {
            "name": "conditionalSharesOut",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "conditionalWinRedeemed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "trader",
            "type": "pubkey"
          },
          {
            "name": "conditionYes",
            "type": "bool"
          },
          {
            "name": "usdcPayout",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "market",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "docs": [
              "Authority that can resolve this market"
            ],
            "type": "pubkey"
          },
          {
            "name": "yesMint",
            "docs": [
              "Mint for the YES outcome token"
            ],
            "type": "pubkey"
          },
          {
            "name": "noMint",
            "docs": [
              "Mint for the NO outcome token"
            ],
            "type": "pubkey"
          },
          {
            "name": "collateralMint",
            "docs": [
              "Collateral token mint (e.g. USDC)"
            ],
            "type": "pubkey"
          },
          {
            "name": "resolutionTime",
            "docs": [
              "Unix timestamp when the market can be resolved"
            ],
            "type": "i64"
          },
          {
            "name": "resolved",
            "docs": [
              "Whether the market has been resolved"
            ],
            "type": "bool"
          },
          {
            "name": "winningOutcome",
            "docs": [
              "The winning outcome: true = YES wins, false = NO wins"
            ],
            "type": "bool"
          },
          {
            "name": "outcomeSet",
            "docs": [
              "Whether winning_outcome has been set"
            ],
            "type": "bool"
          },
          {
            "name": "marketId",
            "docs": [
              "Unique identifier / nonce for this market"
            ],
            "type": "u64"
          },
          {
            "name": "title",
            "docs": [
              "Market title / question (max 128 bytes)"
            ],
            "type": "string"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump"
            ],
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "pairCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "pair",
            "type": "pubkey"
          },
          {
            "name": "marketA",
            "type": "pubkey"
          },
          {
            "name": "marketBGivenA",
            "type": "pubkey"
          },
          {
            "name": "marketBGivenNotA",
            "type": "pubkey"
          },
          {
            "name": "marketBUnconditional",
            "type": "pubkey"
          },
          {
            "name": "eventATitle",
            "type": "string"
          },
          {
            "name": "eventBTitle",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "pool",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "docs": [
              "The market this pool belongs to"
            ],
            "type": "pubkey"
          },
          {
            "name": "yesReserve",
            "docs": [
              "Token account holding YES tokens in the pool"
            ],
            "type": "pubkey"
          },
          {
            "name": "noReserve",
            "docs": [
              "Token account holding NO tokens in the pool"
            ],
            "type": "pubkey"
          },
          {
            "name": "collateralReserve",
            "docs": [
              "Token account holding collateral in the pool"
            ],
            "type": "pubkey"
          },
          {
            "name": "lpMint",
            "docs": [
              "LP token mint"
            ],
            "type": "pubkey"
          },
          {
            "name": "liquidityParam",
            "docs": [
              "Current liquidity parameter L (scaled by SCALE)"
            ],
            "type": "u128"
          },
          {
            "name": "initialLiquidity",
            "docs": [
              "Initial liquidity L₀ for dynamic variant (scaled by SCALE)"
            ],
            "type": "u128"
          },
          {
            "name": "creationTime",
            "docs": [
              "Market creation timestamp (for dynamic variant time calculation)"
            ],
            "type": "i64"
          },
          {
            "name": "maturityTime",
            "docs": [
              "Market maturity timestamp T"
            ],
            "type": "i64"
          },
          {
            "name": "isDynamic",
            "docs": [
              "Whether this pool uses the dynamic variant (L_t = L₀√(T−t))"
            ],
            "type": "bool"
          },
          {
            "name": "totalCollateral",
            "docs": [
              "Total collateral deposited"
            ],
            "type": "u64"
          },
          {
            "name": "feeBps",
            "docs": [
              "Fee in basis points (0-1000)"
            ],
            "type": "u16"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump"
            ],
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "sequiturRegistry",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "pairCount",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
