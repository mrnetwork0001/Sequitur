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
    "description": "Sequitur: conditional escrow for IF A -> THEN B markets on the PREDICT pm-AMM"
  },
  "instructions": [
    {
      "name": "createPair",
      "docs": [
        "Open a conditional escrow (cA_YES / cA_NO mints + collateral vault) on an",
        "open PREDICT Market A."
      ],
      "discriminator": [
        156,
        190,
        126,
        151,
        163,
        62,
        192,
        220
      ],
      "accounts": [
        {
          "name": "creator",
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
            "PREDICT Market A. `Account<Market>` checks it is owned by the PREDICT program."
          ]
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "cYesMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  95,
                  121,
                  101,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "pair"
              }
            ]
          }
        },
        {
          "name": "cNoMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  95,
                  110,
                  111
                ]
              },
              {
                "kind": "account",
                "path": "pair"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "pair"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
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
        "Create the global pair registry. The signer becomes the curation admin."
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
          "name": "admin",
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
      "name": "linkMarkets",
      "docs": [
        "Record the PREDICT markets for B|A (cA_YES collateral), B|not-A (cA_NO)",
        "and the optional standalone B (USDC)."
      ],
      "discriminator": [
        87,
        162,
        135,
        27,
        2,
        96,
        128,
        252
      ],
      "accounts": [
        {
          "name": "creator",
          "signer": true
        },
        {
          "name": "pair",
          "writable": true
        },
        {
          "name": "marketBGivenA"
        },
        {
          "name": "marketBGivenNotA"
        },
        {
          "name": "marketB",
          "optional": true
        }
      ],
      "args": []
    },
    {
      "name": "merge",
      "docs": [
        "Burn matched cA_YES + cA_NO, release the same amount of collateral."
      ],
      "discriminator": [
        148,
        141,
        236,
        47,
        174,
        126,
        69,
        111
      ],
      "accounts": [
        {
          "name": "user",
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
          "name": "collateralMint"
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "cYesMint",
          "writable": true
        },
        {
          "name": "cNoMint",
          "writable": true
        },
        {
          "name": "userCollateral",
          "writable": true
        },
        {
          "name": "userCYes",
          "writable": true
        },
        {
          "name": "userCNo",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "redeem",
      "docs": [
        "After Market A resolves, redeem the winning conditional token 1:1."
      ],
      "discriminator": [
        184,
        12,
        86,
        149,
        70,
        196,
        97,
        225
      ],
      "accounts": [
        {
          "name": "user",
          "signer": true
        },
        {
          "name": "pair"
        },
        {
          "name": "marketA"
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "winningMint",
          "docs": [
            "The winning conditional mint (cA_YES if A = YES, cA_NO if A = NO)."
          ],
          "writable": true
        },
        {
          "name": "userWinning",
          "writable": true
        },
        {
          "name": "userCollateral",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setFeatured",
      "docs": [
        "Admin-only: feature or unfeature a pair in the app. Never touches funds."
      ],
      "discriminator": [
        37,
        1,
        220,
        64,
        221,
        148,
        215,
        24
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "registry",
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
        }
      ],
      "args": [
        {
          "name": "featured",
          "type": "bool"
        }
      ]
    },
    {
      "name": "split",
      "docs": [
        "Lock collateral, mint the same amount of cA_YES and cA_NO."
      ],
      "discriminator": [
        124,
        189,
        27,
        43,
        216,
        40,
        147,
        66
      ],
      "accounts": [
        {
          "name": "user",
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
          "name": "collateralMint"
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "cYesMint",
          "writable": true
        },
        {
          "name": "cNoMint",
          "writable": true
        },
        {
          "name": "userCollateral",
          "writable": true
        },
        {
          "name": "userCYes",
          "writable": true
        },
        {
          "name": "userCNo",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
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
      "name": "marketsLinked",
      "discriminator": [
        44,
        146,
        108,
        65,
        15,
        17,
        223,
        135
      ]
    },
    {
      "name": "merged",
      "discriminator": [
        57,
        129,
        241,
        73,
        156,
        41,
        126,
        251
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
    },
    {
      "name": "redeemed",
      "discriminator": [
        14,
        29,
        183,
        71,
        31,
        165,
        107,
        38
      ]
    },
    {
      "name": "split",
      "discriminator": [
        55,
        233,
        140,
        115,
        4,
        68,
        196,
        35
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
      "msg": "Amount must be greater than zero"
    },
    {
      "code": 6002,
      "name": "stringTooLong",
      "msg": "Title or category exceeds maximum length"
    },
    {
      "code": 6003,
      "name": "collateralMismatch",
      "msg": "Condition market collateral must match the pair collateral mint"
    },
    {
      "code": 6004,
      "name": "duplicateMarkets",
      "msg": "Conditional markets must be distinct"
    },
    {
      "code": 6005,
      "name": "invalidBranchACollateral",
      "msg": "Market B|A must be collateralized by the pair's cA_YES token"
    },
    {
      "code": 6006,
      "name": "invalidBranchNotACollateral",
      "msg": "Market B|not-A must be collateralized by the pair's cA_NO token"
    },
    {
      "code": 6007,
      "name": "invalidUnconditionalCollateral",
      "msg": "Standalone Market B must be collateralized by the pair collateral mint"
    },
    {
      "code": 6008,
      "name": "conditionAlreadyResolved",
      "msg": "Condition market A has already resolved"
    },
    {
      "code": 6009,
      "name": "conditionNotResolved",
      "msg": "Condition market A has not resolved yet"
    },
    {
      "code": 6010,
      "name": "invalidWinningSide",
      "msg": "Condition market A resolved to an unknown side"
    },
    {
      "code": 6011,
      "name": "notWinningToken",
      "msg": "Token is not the winning conditional token"
    },
    {
      "code": 6012,
      "name": "alreadyLinked",
      "msg": "Markets for this pair are already linked"
    },
    {
      "code": 6013,
      "name": "notCreator",
      "msg": "Only the pair creator can do this"
    },
    {
      "code": 6014,
      "name": "notAdmin",
      "msg": "Only the registry admin can do this"
    },
    {
      "code": 6015,
      "name": "insufficientVault",
      "msg": "Escrow vault holds less than the amount owed"
    },
    {
      "code": 6016,
      "name": "branchAuthorityMismatch",
      "msg": "Branch markets must be created by the pair creator"
    }
  ],
  "types": [
    {
      "name": "conditionalPair",
      "docs": [
        "A conditional pair: an escrow that turns 1 collateral (USDC) into",
        "1 cA_YES + 1 cA_NO, settled by the outcome of PREDICT Market A.",
        "",
        "Invariant: before A resolves, vault balance == cA_YES supply == cA_NO supply.",
        "After A resolves, vault balance == supply of the winning token."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "collateralMint",
            "type": "pubkey"
          },
          {
            "name": "marketA",
            "docs": [
              "PREDICT market for the condition A (collateral = `collateral_mint`)."
            ],
            "type": "pubkey"
          },
          {
            "name": "cYesMint",
            "type": "pubkey"
          },
          {
            "name": "cNoMint",
            "type": "pubkey"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "marketBGivenA",
            "docs": [
              "PREDICT market for B, collateralized by cA_YES (lives only in the A=YES world)."
            ],
            "type": "pubkey"
          },
          {
            "name": "marketBGivenNotA",
            "docs": [
              "PREDICT market for B, collateralized by cA_NO (lives only in the A=NO world)."
            ],
            "type": "pubkey"
          },
          {
            "name": "marketB",
            "docs": [
              "Optional standalone PREDICT market for B (collateral = `collateral_mint`)."
            ],
            "type": "pubkey"
          },
          {
            "name": "linked",
            "type": "bool"
          },
          {
            "name": "featured",
            "type": "bool"
          },
          {
            "name": "totalSplit",
            "docs": [
              "Cumulative collateral ever split into conditional tokens."
            ],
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
      "name": "market",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "marketId",
            "type": "u64"
          },
          {
            "name": "collateralMint",
            "type": "pubkey"
          },
          {
            "name": "yesMint",
            "type": "pubkey"
          },
          {
            "name": "noMint",
            "type": "pubkey"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "startTs",
            "type": "i64"
          },
          {
            "name": "endTs",
            "type": "i64"
          },
          {
            "name": "lZero",
            "type": "u128"
          },
          {
            "name": "reserveYes",
            "type": "u128"
          },
          {
            "name": "reserveNo",
            "type": "u128"
          },
          {
            "name": "lastAccrualTs",
            "type": "i64"
          },
          {
            "name": "cumYesPerShare",
            "type": "u128"
          },
          {
            "name": "cumNoPerShare",
            "type": "u128"
          },
          {
            "name": "totalYesDistributed",
            "type": "u64"
          },
          {
            "name": "totalNoDistributed",
            "type": "u64"
          },
          {
            "name": "totalLpShares",
            "type": "u128"
          },
          {
            "name": "resolved",
            "type": "bool"
          },
          {
            "name": "winningSide",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "name",
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          },
          {
            "name": "initialPriceBps",
            "type": "u16"
          },
          {
            "name": "group",
            "type": "pubkey"
          },
          {
            "name": "unclaimedExcessYes",
            "type": "u64"
          },
          {
            "name": "unclaimedExcessNo",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "marketsLinked",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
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
            "name": "marketB",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "merged",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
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
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "marketA",
            "type": "pubkey"
          },
          {
            "name": "cYesMint",
            "type": "pubkey"
          },
          {
            "name": "cNoMint",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "redeemed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "winningSide",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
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
            "name": "admin",
            "docs": [
              "Curates which pairs the app features by default. Has no power over funds."
            ],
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
    },
    {
      "name": "split",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pairId",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    }
  ]
};
