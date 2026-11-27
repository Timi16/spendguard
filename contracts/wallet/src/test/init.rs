//! Creation: the constructor stores the settings, rejects invalid ones, and
//! cannot be run a second time.

use soroban_sdk::{Address, Vec};

use super::*;
use crate::{policy, Error, VERSION};

#[test]
fn constructor_stores_settings() {
    let env = new_env();
    let r1 = Address::generate(&env);
    let r2 = Address::generate(&env);
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            recipients: std::vec![r1.clone(), r2.clone()],
            ..Setup::default()
        },
    );

    let s = ctx.wallet.get_state();
    assert_eq!(s.version, VERSION);
    assert_eq!(s.owner, ctx.owner);
    assert_eq!(s.token, ctx.token);
    assert_eq!(s.tx_limit, 50 * USDC);
    assert_eq!(s.daily_limit, 200 * USDC);
    assert!(s.restrict);
    assert_eq!(s.delay_secs, DELAY);
    assert_eq!(s.balance, 1_000 * USDC);
    assert_eq!(s.ledger_time, T0);
    assert_eq!(s.day, 20_000);
    assert_eq!(s.spent_today, 0);
    assert_eq!(s.remaining_today, 200 * USDC);
    assert_eq!(s.resets_at, 20_001 * DAY);
    assert_eq!(s.recipients, to_vec(&env, &[r1.clone(), r2]));
    assert_eq!(s.pending_limits.len(), 0);
    assert_eq!(s.pending_unrestrict_at, None);
    assert_eq!(s.pending_recipients.len(), 0);
    assert!(ctx.wallet.is_approved(&r1));
    assert_eq!(ctx.wallet.version(), VERSION);
}

#[test]
fn recipients_given_at_creation_are_active_immediately() {
    let env = new_env();
    let r = Address::generate(&env);
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            recipients: std::vec![r.clone()],
            ..Setup::default()
        },
    );
    ctx.wallet.transfer(&r, &(10 * USDC));
    assert_eq!(ctx.balance(&r), 10 * USDC);
}

fn try_create(tx_limit: i128, daily_limit: i128, delay_secs: u64) {
    setup_with(
        &new_env(),
        Setup {
            tx_limit,
            daily_limit,
            delay_secs,
            ..Setup::default()
        },
    );
}

#[test]
#[should_panic(expected = "Error(Contract, #7)")]
fn zero_tx_limit_is_rejected() {
    try_create(0, 200 * USDC, DELAY);
}

#[test]
#[should_panic(expected = "Error(Contract, #7)")]
fn negative_daily_limit_is_rejected() {
    try_create(50 * USDC, -1, DELAY);
}

#[test]
#[should_panic(expected = "Error(Contract, #7)")]
fn tx_limit_above_daily_limit_is_rejected() {
    try_create(201 * USDC, 200 * USDC, DELAY);
}

#[test]
#[should_panic(expected = "Error(Contract, #14)")]
fn delay_below_minimum_is_rejected() {
    try_create(50 * USDC, 200 * USDC, policy::MIN_DELAY_SECS - 1);
}

#[test]
#[should_panic(expected = "Error(Contract, #14)")]
fn delay_above_maximum_is_rejected() {
    try_create(50 * USDC, 200 * USDC, policy::MAX_DELAY_SECS + 1);
}

#[test]
fn delay_bounds_are_accepted() {
    try_create(50 * USDC, 200 * USDC, policy::MIN_DELAY_SECS);
    try_create(50 * USDC, 200 * USDC, policy::MAX_DELAY_SECS);
}

#[test]
#[should_panic(expected = "Error(Contract, #8)")]
fn duplicate_recipients_are_rejected() {
    let env = new_env();
    let r = Address::generate(&env);
    setup_with(
        &env,
        Setup {
            recipients: std::vec![r.clone(), r],
            ..Setup::default()
        },
    );
}

#[test]
#[should_panic(expected = "Error(Contract, #10)")]
fn too_many_recipients_are_rejected() {
    let env = new_env();
    let recipients = (0..=crate::MAX_RECIPIENTS)
        .map(|_| Address::generate(&env))
        .collect();
    setup_with(
        &env,
        Setup {
            recipients,
            ..Setup::default()
        },
    );
}

#[test]
fn full_recipient_list_is_accepted() {
    let env = new_env();
    let recipients: std::vec::Vec<Address> = (0..crate::MAX_RECIPIENTS)
        .map(|_| Address::generate(&env))
        .collect();
    let ctx = setup_with(
        &env,
        Setup {
            recipients,
            ..Setup::default()
        },
    );
    assert_eq!(
        ctx.wallet.get_state().recipients.len(),
        crate::MAX_RECIPIENTS
    );
}

/// The constructor is not an ordinary function: once the vault exists, nobody
/// can call it again to replace the owner or the rules.
#[test]
fn constructor_cannot_be_called_again() {
    let ctx = setup();
    let attacker = ctx.someone();
    let args: Vec<soroban_sdk::Val> = soroban_sdk::IntoVal::into_val(
        &(
            attacker.clone(),
            ctx.token.clone(),
            1_000_000 * USDC,
            1_000_000 * USDC,
            false,
            Vec::<Address>::new(&ctx.env),
            DELAY,
        ),
        &ctx.env,
    );
    let res = ctx.env.try_invoke_contract::<(), Error>(
        &ctx.wallet.address,
        &soroban_sdk::Symbol::new(&ctx.env, "__constructor"),
        args,
    );
    assert!(res.is_err());
    assert_eq!(ctx.wallet.get_state().owner, ctx.owner);
    assert_eq!(ctx.wallet.get_state().tx_limit, 50 * USDC);
}

#[test]
fn error_codes_are_stable() {
    // The web app and the documentation refer to these numbers.
    assert_eq!(Error::InvalidAmount as u32, 1);
    assert_eq!(Error::ExceedsTxLimit as u32, 2);
    assert_eq!(Error::ExceedsDailyLimit as u32, 3);
    assert_eq!(Error::RecipientNotApproved as u32, 4);
    assert_eq!(Error::InsufficientBalance as u32, 5);
    assert_eq!(Error::SelfTransfer as u32, 6);
    assert_eq!(Error::InvalidLimits as u32, 7);
    assert_eq!(Error::RecipientExists as u32, 8);
    assert_eq!(Error::RecipientNotFound as u32, 9);
    assert_eq!(Error::RecipientListFull as u32, 10);
    assert_eq!(Error::Overflow as u32, 11);
    assert_eq!(Error::PendingListFull as u32, 12);
    assert_eq!(Error::NothingPending as u32, 13);
    assert_eq!(Error::InvalidDelay as u32, 14);
}
