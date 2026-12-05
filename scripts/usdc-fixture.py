#!/usr/bin/env python3
"""Write a solana-test-validator --account fixture for an SPL mint at a fixed
address (the mainnet USDC address on localnet), controlled by a local key.

usage: usdc-fixture.py <mint-address> <mint-authority-pubkey> <out.json>
"""
import base64, json, struct, sys

ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

def b58decode(s: str) -> bytes:
    n = 0
    for ch in s:
        n = n * 58 + ALPHABET.index(ch)
    raw = n.to_bytes((n.bit_length() + 7) // 8, "big")
    pad = len(s) - len(s.lstrip("1"))
    out = b"\0" * pad + raw
    if len(out) != 32:
        raise SystemExit(f"not a 32-byte key: {s}")
    return out

mint, authority, out = sys.argv[1:4]
data = (
    struct.pack("<I", 1) + b58decode(authority)  # mint authority: Some
    + struct.pack("<Q", 0)                       # supply
    + bytes([6, 1])                              # decimals, is_initialized
    + struct.pack("<I", 0) + b"\0" * 32          # freeze authority: None
)
assert len(data) == 82
json.dump({
    "pubkey": mint,
    "account": {
        "lamports": 1461600,
        "data": [base64.b64encode(data).decode(), "base64"],
        "owner": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        "executable": False,
        "rentEpoch": 0,
        "space": 82,
    },
}, open(out, "w"))
