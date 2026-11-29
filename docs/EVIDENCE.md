# Evidence

Everything here happened on Stellar Testnet and can be checked by opening the links. The raw record, with full hashes, ledgers and close times, is in [evidence/testnet-run.json](../evidence/testnet-run.json). This page is written from it by `node apps/web/evidence/write-doc.mjs`.

| | |
|---|---|
| Live app | https://usespendguard.xyz |
| Source | https://github.com/Timi16/spendguard |
| Demo video | [docs/evidence/spendguard-demo.mp4](evidence/spendguard-demo.mp4) |
| Screenshots | [docs/evidence/screenshots](evidence/screenshots) |
| Vault used for this evidence | [`CC624ZDPGM7E3OMPMJOJA4TINDSHHLUTBCMPT6I2NMO2X5UAYL2WEO6U`](https://stellar.expert/explorer/testnet/contract/CC624ZDPGM7E3OMPMJOJA4TINDSHHLUTBCMPT6I2NMO2X5UAYL2WEO6U) |
| Factory | [`CAAV34GXRIMDYUGDRC5XEOPE4TESGCXU2OLDOIDLFEE2KGO52VWPUKBX`](https://stellar.expert/explorer/testnet/contract/CAAV34GXRIMDYUGDRC5XEOPE4TESGCXU2OLDOIDLFEE2KGO52VWPUKBX) |
| Testnet USDC | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |
| Vault code (SHA-256) | `fa8dc0630d7cbbd524dca258d655c83a90801f2e83b68bd516e79102ae44f720` |
| Test results | [docs/TEST_RESULTS.md](TEST_RESULTS.md) |

## 1. Each requirement and its proof

The numbers refer to the table in section 2. "Contract tests" are the test files in [contracts/wallet/src/test](../contracts/wallet/src/test).

| Requirement | On Testnet | Contract tests |
|---|---|---|
| The smart wallet initializes successfully on Stellar Testnet | [1](https://stellar.expert/explorer/testnet/tx/1aeb452545c94068031cbbc0e3926a9da378a3ac7c3f7a209fb27eb7184dc2bf) created the vault and 1r read it back | `init` |
| An authorized user can execute a permitted USDC transfer | [3](https://stellar.expert/explorer/testnet/tx/7143d4391fb9602833e092eac625086d246d8cc833549704513f4c4e05514c0d) | `limits`, `auth` |
| An unauthorized user cannot execute a transfer | [4](https://stellar.expert/explorer/testnet/tx/07462e85d4ca26aac09d3a57aec41ccebfd5d1f7de046e10cf37707e40ebb8f7) | `auth` |
| Transfers exceeding the transaction limit are rejected | [8b](https://stellar.expert/explorer/testnet/tx/594d898833478a6f01c237b897d1736f5c6edadefdfd1eb7aea705050b4bde14) on the ledger, 7 in simulation | `limits` |
| Transfers exceeding the remaining daily allowance are rejected | [14b](https://stellar.expert/explorer/testnet/tx/35a35baf3402905c4f3abb014bb4922d8c9add54523d1ebc2565e8eab3be2a1f) on the ledger, 13 in simulation | `daily` |
| The daily spending counter resets correctly at the UTC calendar-day boundary | Section 3: 120.00 spent one day, 0.00 on a later day | `daily`, `vectors` |
| Transfers to unapproved addresses are rejected when recipient restrictions are enabled | [12b](https://stellar.expert/explorer/testnet/tx/19ed366321a3caea9285117b4a8b0a91d1d4c05ed1c1c06bc8cac9726bec063c) on the ledger, 10 and 11b in simulation | `recipients` |
| Transfers to approved addresses can proceed when other policies are satisfied | [3](https://stellar.expert/explorer/testnet/tx/7143d4391fb9602833e092eac625086d246d8cc833549704513f4c4e05514c0d), [11c](https://stellar.expert/explorer/testnet/tx/734049b202aa4a3224c7a7b66cfa1a8427042f7a757055f644760cedaf9aefc6) | `recipients` |
| Unauthorized policy modifications are rejected | [5a](https://stellar.expert/explorer/testnet/tx/bd5b8375939ba3124ae778177d419673c8fe3562d0ce33e4167f44ae65f49e90), [5b](https://stellar.expert/explorer/testnet/tx/0f935f84a4c28f6e0cdd12dc637a6e9cf5a01380a3f92a6bb8c850561900e9fe), [5c](https://stellar.expert/explorer/testnet/tx/0f4bb01f722cd72383f9c08c933ee7dc3e39305f2d1d67277bd58c45b19862b6), [5d](https://stellar.expert/explorer/testnet/tx/e5c4dd15e2019b482cb10473b7bfdeef49bbd51551f355d4d96f7ab5462655f5) | `auth` |
| Failed transactions do not incorrectly increase recorded spending | The "spent" columns below never change on a failure, and 15 adds up the day | `daily`, `props` |
| Policy enforcement cannot be bypassed through supported contract-interaction paths | [6a](https://stellar.expert/explorer/testnet/tx/01d1d25d3c4590b3c88701f5be54ab7ab814e47daad7d7d251f2efafcf1fd5ff), [6b](https://stellar.expert/explorer/testnet/tx/00e71689c57c9a0170b385c84e1998145c9be74101e0a66718d9743e440cfc6f), [6c](https://stellar.expert/explorer/testnet/tx/cdceb2c0fc0dc7fe19e4bf4fb703cc4bf2d9d24c998dd115669f6bd298e5a777), [6e](https://stellar.expert/explorer/testnet/tx/ce5ed5144251d9dafaf3756d03ae3f56155922c21454cd4f210d411530e1e53b) on the ledger, 6d, 6f and 6g in simulation, 16 lists every function | `bypass` |
| At least one successful Testnet transfer is independently verifiable | [3](https://stellar.expert/explorer/testnet/tx/7143d4391fb9602833e092eac625086d246d8cc833549704513f4c4e05514c0d): 30 USDC, open it on stellar.expert |  |
| The demonstration includes both successful and rejected transactions | 10 successful, 12 failed on the ledger, 8 rejected in simulation |  |

## 2. The run

Run on 2026-11-29. The vault started with 50 USDC per payment, 100 per day, only people on the list, and a 60 second wait for loosening.

| Account | Address |
|---|---|
| Owner | [`GDKURWPYDS5L4MTSJIAUNAFQRU74TGWD43SPU6OGXY7LU6DFZ4RHHVTV`](https://stellar.expert/explorer/testnet/account/GDKURWPYDS5L4MTSJIAUNAFQRU74TGWD43SPU6OGXY7LU6DFZ4RHHVTV) |
| Approved recipient | [`GCRGFPJFTK34HDTDQISANCAYZEIUEIAMXVL2IUSODXMURBXHWEPBOUHP`](https://stellar.expert/explorer/testnet/account/GCRGFPJFTK34HDTDQISANCAYZEIUEIAMXVL2IUSODXMURBXHWEPBOUHP) |
| Second recipient | [`GDG653XRTMKAWTM26OQHICPA5HFM4NROPUW3XVJR4KM5GRKAXIXYS77Z`](https://stellar.expert/explorer/testnet/account/GDG653XRTMKAWTM26OQHICPA5HFM4NROPUW3XVJR4KM5GRKAXIXYS77Z) |
| Stranger | [`GDVADXMLKFHE4H53XB5LUQVGUUQZQITZL7YSUOSRU5NDVIFLYD53LJPJ`](https://stellar.expert/explorer/testnet/account/GDVADXMLKFHE4H53XB5LUQVGUUQZQITZL7YSUOSRU5NDVIFLYD53LJPJ) |

| # | What happened | Result | Reason | Spent before → after | Transaction |
|---|---|---|---|---|---|
| 1 | create_wallet: 50 per payment, 100 per day, list only, 60 s delay. Vault CC624ZDPGM7E3OMPMJOJA4TINDSHHLUTBCMPT6I2NMO2X5UAYL2WEO6U | SUCCESS |  |  | [`1aeb452545c9…`](https://stellar.expert/explorer/testnet/tx/1aeb452545c94068031cbbc0e3926a9da378a3ac7c3f7a209fb27eb7184dc2bf) |
| 1r | get_state: owner, USDC token and limits read back from the contract at https://stellar.expert/explorer/testnet/contract/CC624ZDPGM7E3OMPMJOJA4TINDSHHLUTBCMPT6I2NMO2X5UAYL2WEO6U | READ |  |  |  |
| 2 | The owner moves 300 USDC into the vault | SUCCESS |  | 0.00 → 0.00 | [`986f6530d5e2…`](https://stellar.expert/explorer/testnet/tx/986f6530d5e2ccea4be5bb7232c664f37ab0a392bcb028e59ef58fc676b08b53) |
| 3 | The owner sends 30 USDC to the approved recipient | SUCCESS |  | 0.00 → 30.00 | [`7143d4391fb9…`](https://stellar.expert/explorer/testnet/tx/7143d4391fb9602833e092eac625086d246d8cc833549704513f4c4e05514c0d) |
| 4 | A stranger tries to send 10 USDC from the vault | FAILED on the ledger | NotAuthorized | 30.00 → 30.00 | [`07462e85d4ca…`](https://stellar.expert/explorer/testnet/tx/07462e85d4ca26aac09d3a57aec41ccebfd5d1f7de046e10cf37707e40ebb8f7) |
| 5a | A stranger tries set_limits(1000, 10000) | FAILED on the ledger | NotAuthorized | 30.00 → 30.00 | [`bd5b8375939b…`](https://stellar.expert/explorer/testnet/tx/bd5b8375939ba3124ae778177d419673c8fe3562d0ce33e4167f44ae65f49e90) |
| 5b | A stranger tries to turn the recipient list off | FAILED on the ledger | NotAuthorized | 30.00 → 30.00 | [`0f935f84a4c2…`](https://stellar.expert/explorer/testnet/tx/0f935f84a4c28f6e0cdd12dc637a6e9cf5a01380a3f92a6bb8c850561900e9fe) |
| 5c | A stranger tries to add themselves to the list | FAILED on the ledger | NotAuthorized | 30.00 → 30.00 | [`0f4bb01f722c…`](https://stellar.expert/explorer/testnet/tx/0f4bb01f722cd72383f9c08c933ee7dc3e39305f2d1d67277bd58c45b19862b6) |
| 5d | A stranger tries to remove the approved recipient | FAILED on the ledger | NotAuthorized | 30.00 → 30.00 | [`e5c4dd15e201…`](https://stellar.expert/explorer/testnet/tx/e5c4dd15e2019b482cb10473b7bfdeef49bbd51551f355d4d96f7ab5462655f5) |
| 6a | The owner calls USDC transfer directly, taking 200 from the vault | FAILED on the ledger | NotAuthorized |  | [`01d1d25d3c45…`](https://stellar.expert/explorer/testnet/tx/01d1d25d3c4590b3c88701f5be54ab7ab814e47daad7d7d251f2efafcf1fd5ff) |
| 6b | A stranger calls USDC transfer directly, sending 200 from the vault to the approved recipient | FAILED on the ledger | NotAuthorized | 90.00 → 90.00 | [`00e71689c57c…`](https://stellar.expert/explorer/testnet/tx/00e71689c57c9a0170b385c84e1998145c9be74101e0a66718d9743e440cfc6f) |
| 6c | The owner tries to give themselves a USDC allowance over the vault | FAILED on the ledger | NotAuthorized |  | [`cdceb2c0fc0d…`](https://stellar.expert/explorer/testnet/tx/cdceb2c0fc0dc7fe19e4bf4fb703cc4bf2d9d24c998dd115669f6bd298e5a777) |
| 6d | The owner spends through transfer_from without an allowance | REJECTED in simulation | Allowance (error 9, USDC contract) | 30.00 → 30.00 |  |
| 6e | The owner tries to burn the vault's USDC | FAILED on the ledger | NotAuthorized |  | [`ce5ed5144251…`](https://stellar.expert/explorer/testnet/tx/ce5ed5144251d9dafaf3756d03ae3f56155922c21454cd4f210d411530e1e53b) |
| 6f | Calling the vault's constructor again to replace its owner and rules | REJECTED in simulation | HostError: Error(Context, InvalidAction) | 30.00 → 30.00 |  |
| 6g | Creating a second vault for the same owner, with looser rules | REJECTED in simulation | WalletExists (error 1, factory contract) | 30.00 → 30.00 |  |
| 7 | 60 USDC with a limit of 50 per payment | REJECTED in simulation | ExceedsTxLimit (error 2, vault contract) | 30.00 → 30.00 |  |
| 8a | The owner lowers the per-payment limit to 20. It applies at once | SUCCESS |  | 30.00 → 30.00 | [`013afe6f59fb…`](https://stellar.expert/explorer/testnet/tx/013afe6f59fba1bb71060ec57bae74d82f621a31510f129149b9fbf89a3b90e3) |
| 8b | 25 USDC, signed while the limit was 50 | FAILED on the ledger | ExceedsTxLimit (error 2, vault contract) | 30.00 → 30.00 | [`594d89883347…`](https://stellar.expert/explorer/testnet/tx/594d898833478a6f01c237b897d1736f5c6edadefdfd1eb7aea705050b4bde14) |
| 9a | The owner raises the per-payment limit back to 50. It waits 60 s | SUCCESS |  | 30.00 → 30.00 | [`b84337fd4dfe…`](https://stellar.expert/explorer/testnet/tx/b84337fd4dfe61178c89b95a8b92f14b3fbf81da2d0ef7ffba82d7af6efc9ed5) |
| 9b | 25 USDC before the raise takes effect | REJECTED in simulation | ExceedsTxLimit (error 2, vault contract) | 30.00 → 30.00 |  |
| 10 | 5 USDC to an address that is not on the list | REJECTED in simulation | RecipientNotApproved (error 4, vault contract) | 30.00 → 30.00 |  |
| 11a | The owner adds a second recipient. It waits 60 s | SUCCESS |  | 30.00 → 30.00 | [`526be75fb182…`](https://stellar.expert/explorer/testnet/tx/526be75fb18235bd66a72223470a8a4c71993670b800dfee09a3012bd19f92a5) |
| 11b | 5 USDC to the new recipient before the wait is over | REJECTED in simulation | RecipientNotApproved (error 4, vault contract) | 30.00 → 30.00 |  |
| 9c | 25 USDC once the raise is in force | SUCCESS |  | 30.00 → 55.00 | [`714a08c695bb…`](https://stellar.expert/explorer/testnet/tx/714a08c695bb4af2db4c0fa9275eef3dedaf20fb5c5fc71de60fab1ece3f5e8f) |
| 11c | 10 USDC to the second recipient, now approved | SUCCESS |  | 55.00 → 65.00 | [`734049b202aa…`](https://stellar.expert/explorer/testnet/tx/734049b202aa4a3224c7a7b66cfa1a8427042f7a757055f644760cedaf9aefc6) |
| 12a | The owner removes the second recipient. It applies at once | SUCCESS |  | 65.00 → 65.00 | [`b4925c99392a…`](https://stellar.expert/explorer/testnet/tx/b4925c99392ab4c921436fc4bfce3e94883cc4a04126685968f4ffa2bf6d84af) |
| 12b | 5 USDC to them, signed while they were still approved | FAILED on the ledger | RecipientNotApproved (error 4, vault contract) | 65.00 → 65.00 | [`19ed366321a3…`](https://stellar.expert/explorer/testnet/tx/19ed366321a3caea9285117b4a8b0a91d1d4c05ed1c1c06bc8cac9726bec063c) |
| 13 | 40 USDC with 35 left today | REJECTED in simulation | ExceedsDailyLimit (error 3, vault contract) | 65.00 → 65.00 |  |
| 14a | 25 USDC, leaving 10 for today | SUCCESS |  | 65.00 → 90.00 | [`ec3194554023…`](https://stellar.expert/explorer/testnet/tx/ec3194554023deb8cb7ffac59c3a1075ea1de52f8a754ae596015099c4a2a946) |
| 14b | 15 USDC, signed while 35 was left | FAILED on the ledger | ExceedsDailyLimit (error 3, vault contract) | 90.00 → 90.00 | [`35a35baf3402…`](https://stellar.expert/explorer/testnet/tx/35a35baf3402905c4f3abb014bb4922d8c9add54523d1ebc2565e8eab3be2a1f) |
| 15 | Recorded spending is 90.00 USDC: exactly the successful payments (30 + 25 + 10 + 25). The vault holds 210.00 of the 300 put in | READ |  | 90.00 |  |
| 16 | The vault's code (SHA-256 fa8dc0630d7cbbd524dca258d655c83a90801f2e83b68bd516e79102ae44f720) has these functions and no others: __constructor, add_recipient, bump, cancel_pending, get_state, is_approved, remaining_today, remove_recipient, set_limits, set_restriction, transfer, version. Only transfer moves USDC. There is no approve, withdraw, upgrade or owner change | READ |  |  |  |

### How the failures got onto the ledger

A payment that breaks a rule is stopped in simulation, so normally it is never sent. That is what the app shows as Blocked. To show that the ledger refuses too:

- **8b, 12b and 14b** were simulated and signed while they were still allowed. The owner's previous transaction then changed the vault, and the payment failed when it executed. Nothing was altered after simulation.
- **4, 5a to 5d and 6a to 6e** were sent without the authorization they need. 6d was refused in simulation, so there is no transaction for it.

A failed transaction still appears on the ledger and pays a network fee. It changes nothing else.

## 3. The UTC day boundary

Recorded by `pnpm evidence:reset`, which spends on the vault above on both sides of a real 00:00 UTC. The results appear here once it has run.

### An earlier vault, on two different days

Vault [`CDELVQRJJCSRLWGNZWYZOV7FFXJMRDNBQCRHVPEWEJ52PADTDHXCAMBC`](https://stellar.expert/explorer/testnet/contract/CDELVQRJJCSRLWGNZWYZOV7FFXJMRDNBQCRHVPEWEJ52PADTDHXCAMBC) spent up to its recorded total on one UTC day. Read on a later day, with nothing sent in between, its counter is zero. This vault only serves as a reading: nobody reset it.

| Ledger time | Payment | Recorded spent that day | UTC day | Transaction |
|---|---|---|---|---|
| 2026-11-27T15:49:04Z | 30.00 | 30.00 | 20784 | [`168535984c4f…`](https://stellar.expert/explorer/testnet/tx/168535984c4f62160976cf6745aafa05068f2e8c6a1f4d2cb3e6a7e5e85fe7eb) |
| 2026-11-27T15:49:14Z | 50.00 | 80.00 | 20784 | [`6f17aa907ac1…`](https://stellar.expert/explorer/testnet/tx/6f17aa907ac1adbfd17999fd7e029088ff97ddfda252dde34ef3b4b0dffe5259) |
| 2026-11-27T15:51:09Z | 40.00 | 120.00 | 20784 | [`e7bc69b3d4b3…`](https://stellar.expert/explorer/testnet/tx/e7bc69b3d4b3c1480bbc87f0ec0689904b40bed0613e8257db99f6e9a50c365b) |
| 2026-11-29T14:34:35Z | none, `get_state` | **0.00**, 300.00 of 300.00 left | 20786 | |

Raw record: [evidence/utc-reset-earlier.json](../evidence/utc-reset-earlier.json).

The rule itself is `day = ledger timestamp / 86,400`, described in [POLICIES.md](POLICIES.md). The contract tests move the clock to the last second of a day and the first of the next.

## 4. The video

[docs/evidence/spendguard-demo.mp4](evidence/spendguard-demo.mp4), 5 minutes 26 seconds, with captions naming the requirement on screen. It was recorded from the production build running locally, against the deployed Testnet contracts. A throwaway test key stands in for the wallet extension, so the extension's own approval window is not shown. Waiting time is cut out. Nothing else is staged: the transactions are real, and the ones on stellar.expert are opened on screen.

| Time | What it shows |
|---|---|
| 0:06 | The landing page |
| 0:18 | Connecting and creating a vault, with limits and an approved recipient |
| 0:54 | Getting test USDC and funding the vault |
| 1:34 | A permitted payment, then its page on stellar.expert at 1:59 |
| 2:06 | Over the transaction limit, rejected |
| 2:42 | Over the remaining daily allowance, rejected |
| 2:56 | An unapproved address, rejected |
| 3:08 | Adding that address, waiting, then paying it at 3:47 |
| 4:10 | Activity, and spending that counts only the successful payments |
| 4:24 | Transactions rejected on the ledger, opened on stellar.expert |
| 4:58 | The daily counter on a later day |
| 5:11 | Test results and addresses |

## 5. Run it again

```sh
pnpm evidence         # sections 1 and 2. Uses Stellar CLI identities named spendguard-demo-*
pnpm evidence:reset   # section 3. Start it before midnight UTC
```

The first command needs an owner identity that has no vault yet. Secrets stay in the Stellar CLI and are never printed or saved here.
