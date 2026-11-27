//! Factory tests. They deploy the real vault code (the built wasm), so they
//! also show the whole path a user takes: create a vault, fund it, pay from it.
//!
//! Build the contracts first: `stellar contract build`.

extern crate std;

use soroban_sdk::{
    testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    xdr::ToXdr,
    Address, BytesN, Env, Event as _, IntoVal, Vec,
};

use crate::{FactoryError, SpendGuardFactory, SpendGuardFactoryClient, WalletCreated};

mod wallet {
    soroban_sdk::contractimport!(
        file = "../../target/wasm32v1-none/release/spendguard_wallet.wasm"
    );
}

const USDC: i128 = 10_000_000;
const DELAY: u64 = 3_600;
const T0: u64 = 20_000 * 86_400 + 36_000;

struct Ctx {
    env: Env,
    token: Address,
    wasm_hash: BytesN<32>,
    factory: SpendGuardFactoryClient<'static>,
}

fn setup() -> Ctx {
    let env = Env::default();
    env.ledger().set_timestamp(T0);
    env.mock_all_auths();
    let token = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let wasm_hash = env.deployer().upload_contract_wasm(wallet::WASM);
    let factory_id = env.register(SpendGuardFactory, (token.clone(), wasm_hash.clone()));
    Ctx {
        factory: SpendGuardFactoryClient::new(&env, &factory_id),
        env,
        token,
        wasm_hash,
    }
}

fn no_recipients(env: &Env) -> Vec<Address> {
    Vec::new(env)
}

fn create(ctx: &Ctx, owner: &Address) -> wallet::Client<'static> {
    let addr = ctx.factory.create_wallet(
        owner,
        &(50 * USDC),
        &(200 * USDC),
        &false,
        &no_recipients(&ctx.env),
        &DELAY,
    );
    wallet::Client::new(&ctx.env, &addr)
}

#[test]
fn factory_remembers_its_token_and_vault_code() {
    let ctx = setup();
    assert_eq!(ctx.factory.token(), ctx.token);
    assert_eq!(ctx.factory.wallet_wasm_hash(), ctx.wasm_hash);
}

#[test]
fn create_wallet_deploys_a_configured_vault_and_registers_it() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    let recipient = Address::generate(&ctx.env);
    assert_eq!(ctx.factory.wallet_of(&owner), None);

    let addr = ctx.factory.create_wallet(
        &owner,
        &(25 * USDC),
        &(100 * USDC),
        &true,
        &Vec::from_array(&ctx.env, [recipient.clone()]),
        &DELAY,
    );
    assert_eq!(
        ctx.env
            .events()
            .all()
            .filter_by_contract(&ctx.factory.address),
        [WalletCreated {
            owner: owner.clone(),
            wallet: addr.clone(),
        }
        .to_xdr(&ctx.env, &ctx.factory.address)]
    );
    assert_eq!(ctx.factory.wallet_of(&owner), Some(addr.clone()));

    let s = wallet::Client::new(&ctx.env, &addr).get_state();
    assert_eq!(s.owner, owner);
    assert_eq!(s.token, ctx.token); // the factory's token, not one the caller chose
    assert_eq!(s.tx_limit, 25 * USDC);
    assert_eq!(s.daily_limit, 100 * USDC);
    assert!(s.restrict);
    assert_eq!(s.delay_secs, DELAY);
    assert_eq!(s.recipients, Vec::from_array(&ctx.env, [recipient]));
    assert_eq!(s.balance, 0);
}

#[test]
fn vault_address_follows_from_the_owner() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    let salt: BytesN<32> = ctx
        .env
        .crypto()
        .sha256(&owner.clone().to_xdr(&ctx.env))
        .to_bytes();
    let predicted = ctx
        .env
        .deployer()
        .with_address(ctx.factory.address.clone(), salt)
        .deployed_address();

    assert_eq!(create(&ctx, &owner).address, predicted);
}

#[test]
fn each_owner_gets_their_own_vault() {
    let ctx = setup();
    let alice = Address::generate(&ctx.env);
    let bob = Address::generate(&ctx.env);
    let a = create(&ctx, &alice);
    let b = create(&ctx, &bob);

    assert_ne!(a.address, b.address);
    assert_eq!(a.get_state().owner, alice);
    assert_eq!(b.get_state().owner, bob);
    assert_eq!(ctx.factory.wallet_of(&alice), Some(a.address));
    assert_eq!(ctx.factory.wallet_of(&bob), Some(b.address));
}

#[test]
fn an_owner_cannot_create_a_second_vault() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    let first = create(&ctx, &owner);

    let again = ctx.factory.try_create_wallet(
        &owner,
        &(1_000 * USDC),
        &(1_000 * USDC),
        &false,
        &no_recipients(&ctx.env),
        &DELAY,
    );
    assert_eq!(again, Err(Ok(FactoryError::WalletExists)));

    // The first vault and its rules are untouched.
    assert_eq!(ctx.factory.wallet_of(&owner), Some(first.address.clone()));
    assert_eq!(first.get_state().tx_limit, 50 * USDC);
}

#[test]
fn a_vault_cannot_be_created_without_the_owners_authorization() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    ctx.env.set_auths(&[]);

    let res = ctx.factory.try_create_wallet(
        &owner,
        &(50 * USDC),
        &(200 * USDC),
        &false,
        &no_recipients(&ctx.env),
        &DELAY,
    );
    assert!(res.is_err());
    assert_eq!(ctx.factory.wallet_of(&owner), None);
}

/// Nobody can create someone else's vault for them, with rules or recipients
/// of their own choosing.
#[test]
fn nobody_can_create_a_vault_in_someone_elses_name() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    let attacker = Address::generate(&ctx.env);
    let recipients = Vec::from_array(&ctx.env, [attacker.clone()]);
    ctx.env.mock_auths(&[MockAuth {
        address: &attacker,
        invoke: &MockAuthInvoke {
            contract: &ctx.factory.address,
            fn_name: "create_wallet",
            args: (
                owner.clone(),
                1_000_000 * USDC,
                1_000_000 * USDC,
                true,
                recipients.clone(),
                60u64,
            )
                .into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);

    let res = ctx.factory.try_create_wallet(
        &owner,
        &(1_000_000 * USDC),
        &(1_000_000 * USDC),
        &true,
        &recipients,
        &60,
    );
    assert!(res.is_err());
    assert_eq!(ctx.factory.wallet_of(&owner), None);
}

#[test]
fn invalid_rules_create_nothing() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);

    // Per-payment limit above the daily limit.
    let res = ctx.factory.try_create_wallet(
        &owner,
        &(300 * USDC),
        &(200 * USDC),
        &false,
        &no_recipients(&ctx.env),
        &DELAY,
    );
    assert!(res.is_err());
    // Delay below the minimum.
    let res = ctx.factory.try_create_wallet(
        &owner,
        &(50 * USDC),
        &(200 * USDC),
        &false,
        &no_recipients(&ctx.env),
        &5,
    );
    assert!(res.is_err());
    assert_eq!(ctx.factory.wallet_of(&owner), None);

    // The owner can still create a valid vault afterwards.
    create(&ctx, &owner);
    assert!(ctx.factory.wallet_of(&owner).is_some());
}

/// The whole path on the deployed code: create, fund, pay within the rules,
/// get rejected outside them.
#[test]
fn a_created_vault_enforces_its_rules() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    let friend = Address::generate(&ctx.env);
    let vault = create(&ctx, &owner);
    StellarAssetClient::new(&ctx.env, &ctx.token).mint(&vault.address, &(1_000 * USDC));
    let usdc = TokenClient::new(&ctx.env, &ctx.token);

    vault.transfer(&friend, &(30 * USDC));
    assert_eq!(usdc.balance(&friend), 30 * USDC);

    assert_eq!(
        vault.try_transfer(&friend, &(75 * USDC)),
        Err(Ok(wallet::Error::ExceedsTxLimit))
    );
    for _ in 0..3 {
        vault.transfer(&friend, &(50 * USDC));
    }
    assert_eq!(
        vault.try_transfer(&friend, &(30 * USDC)),
        Err(Ok(wallet::Error::ExceedsDailyLimit))
    );
    assert_eq!(vault.remaining_today(), 20 * USDC);

    ctx.env.ledger().set_timestamp(20_001 * 86_400);
    assert_eq!(vault.remaining_today(), 200 * USDC);
    vault.transfer(&friend, &(30 * USDC));
    assert_eq!(usdc.balance(&vault.address), 790 * USDC);
}

/// The factory has no power over a vault once it exists.
#[test]
fn the_factory_cannot_move_a_vaults_funds_or_change_its_rules() {
    let ctx = setup();
    let owner = Address::generate(&ctx.env);
    let vault = create(&ctx, &owner);
    StellarAssetClient::new(&ctx.env, &ctx.token).mint(&vault.address, &(100 * USDC));
    let factory = ctx.factory.address.clone();

    ctx.env.mock_auths(&[MockAuth {
        address: &factory,
        invoke: &MockAuthInvoke {
            contract: &vault.address,
            fn_name: "transfer",
            args: (factory.clone(), 10 * USDC).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);
    assert!(vault.try_transfer(&factory, &(10 * USDC)).is_err());
    assert!(vault
        .try_set_limits(&(1_000 * USDC), &(1_000 * USDC))
        .is_err());
    assert_eq!(
        TokenClient::new(&ctx.env, &ctx.token).balance(&vault.address),
        100 * USDC
    );
}

// ---------------------------------------------------------------------------
// The built vault code exposes exactly the documented functions.
// ---------------------------------------------------------------------------

fn leb128(bytes: &[u8]) -> (usize, usize) {
    let (mut value, mut shift, mut used) = (0usize, 0, 0);
    for b in bytes {
        value |= ((b & 0x7f) as usize) << shift;
        shift += 7;
        used += 1;
        if b & 0x80 == 0 {
            break;
        }
    }
    (value, used)
}

/// Reads the function names from the `contractspecv0` section of a contract wasm.
fn exported_functions(wasm: &[u8]) -> std::vec::Vec<std::string::String> {
    use soroban_sdk::xdr::{Limited, Limits, ReadXdr, ScSpecEntry};

    let mut names = std::vec![];
    let mut i = 8; // magic + version
    while i < wasm.len() {
        let id = wasm[i];
        let (size, used) = leb128(&wasm[i + 1..]);
        let payload = &wasm[i + 1 + used..i + 1 + used + size];
        i += 1 + used + size;
        if id != 0 {
            continue;
        }
        let (name_len, used) = leb128(payload);
        if &payload[used..used + name_len] != b"contractspecv0" {
            continue;
        }
        let data = &payload[used + name_len..];
        let mut reader = Limited::new(std::io::Cursor::new(data), Limits::none());
        for entry in ScSpecEntry::read_xdr_iter(&mut reader) {
            if let ScSpecEntry::FunctionV0(f) = entry.unwrap() {
                names.push(f.name.to_utf8_string().unwrap());
            }
        }
    }
    names.sort();
    names
}

/// `transfer` is the only one of these that moves funds. There is no
/// `initialize`, `upgrade`, `approve`, `withdraw` or generic `execute`. Adding
/// a function to the vault makes this test fail until it is listed here on
/// purpose.
#[test]
fn the_vault_exposes_only_the_documented_functions() {
    assert_eq!(
        exported_functions(wallet::WASM),
        [
            "__constructor",
            "add_recipient",
            "bump",
            "cancel_pending",
            "get_state",
            "is_approved",
            "remaining_today",
            "remove_recipient",
            "set_limits",
            "set_restriction",
            "transfer",
            "version",
        ]
    );
}
