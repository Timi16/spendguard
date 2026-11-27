//! Amount validity and the per-payment limit.

use super::*;
use crate::Error;

#[test]
fn zero_and_negative_amounts_are_rejected() {
    let ctx = setup();
    let to = ctx.someone();

    assert_eq!(
        ctx.wallet.try_transfer(&to, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        ctx.wallet.try_transfer(&to, &-1),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        ctx.wallet.try_transfer(&to, &(-30 * USDC)),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
    assert_eq!(ctx.wallet.get_state().spent_today, 0);
}

#[test]
fn smallest_unit_can_be_sent() {
    let ctx = setup();
    let to = ctx.someone();

    ctx.wallet.transfer(&to, &1); // 0.0000001
    assert_eq!(ctx.balance(&to), 1);
    assert_eq!(ctx.wallet.get_state().spent_today, 1);
}

/// The example from the specification: with a limit of 50, a payment of 30 is
/// allowed and a payment of 75 is rejected.
#[test]
fn payment_within_limit_is_allowed_and_above_limit_is_rejected() {
    let ctx = setup();
    let to = ctx.someone();

    ctx.wallet.transfer(&to, &(30 * USDC));
    assert_eq!(ctx.balance(&to), 30 * USDC);
    assert_eq!(ctx.vault_balance(), 970 * USDC);

    assert_eq!(
        ctx.wallet.try_transfer(&to, &(75 * USDC)),
        Err(Ok(Error::ExceedsTxLimit))
    );
    assert_eq!(ctx.balance(&to), 30 * USDC);
    assert_eq!(ctx.vault_balance(), 970 * USDC);
    assert_eq!(ctx.wallet.get_state().spent_today, 30 * USDC);
}

#[test]
fn payment_exactly_at_limit_is_allowed_and_one_unit_above_is_rejected() {
    let ctx = setup();
    let to = ctx.someone();

    assert_eq!(
        ctx.wallet.try_transfer(&to, &(50 * USDC + 1)),
        Err(Ok(Error::ExceedsTxLimit))
    );
    ctx.wallet.transfer(&to, &(50 * USDC));
    assert_eq!(ctx.balance(&to), 50 * USDC);
}

#[test]
fn payment_above_balance_is_rejected() {
    let env = new_env();
    let ctx = setup_with(
        &env,
        Setup {
            funding: 20 * USDC,
            ..Setup::default()
        },
    );
    let to = ctx.someone();

    assert_eq!(
        ctx.wallet.try_transfer(&to, &(30 * USDC)),
        Err(Ok(Error::InsufficientBalance))
    );
    assert_eq!(ctx.wallet.get_state().spent_today, 0);
    ctx.wallet.transfer(&to, &(20 * USDC));
    assert_eq!(ctx.vault_balance(), 0);
}

#[test]
fn payment_to_the_vault_itself_is_rejected() {
    let ctx = setup();
    assert_eq!(
        ctx.wallet.try_transfer(&ctx.wallet.address, &(10 * USDC)),
        Err(Ok(Error::SelfTransfer))
    );
    assert_eq!(ctx.wallet.get_state().spent_today, 0);
}

/// When several rules fail at once, the reported one follows the documented
/// order: amount, self, per-payment limit, daily limit, recipient, balance.
#[test]
fn first_failing_rule_is_reported() {
    let env = new_env();
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            funding: 10 * USDC,
            ..Setup::default()
        },
    );
    let stranger = ctx.someone();

    // Over the per-payment limit, over the daily limit, unapproved and unfunded.
    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &(500 * USDC)),
        Err(Ok(Error::ExceedsTxLimit))
    );
    // Within both limits, but unapproved and unfunded.
    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &(40 * USDC)),
        Err(Ok(Error::RecipientNotApproved))
    );
}

#[test]
fn lowering_limits_applies_to_the_next_payment() {
    let ctx = setup();
    let to = ctx.someone();

    ctx.wallet.set_limits(&(20 * USDC), &(200 * USDC));
    assert_eq!(
        ctx.wallet.try_transfer(&to, &(30 * USDC)),
        Err(Ok(Error::ExceedsTxLimit))
    );
    ctx.wallet.transfer(&to, &(20 * USDC));
}

#[test]
fn invalid_limit_updates_are_rejected() {
    let ctx = setup();
    let before = ctx.wallet.get_state();

    assert_eq!(
        ctx.wallet.try_set_limits(&0, &(200 * USDC)),
        Err(Ok(Error::InvalidLimits))
    );
    assert_eq!(
        ctx.wallet.try_set_limits(&(50 * USDC), &0),
        Err(Ok(Error::InvalidLimits))
    );
    assert_eq!(
        ctx.wallet.try_set_limits(&-1, &-1),
        Err(Ok(Error::InvalidLimits))
    );
    assert_eq!(
        ctx.wallet.try_set_limits(&(300 * USDC), &(200 * USDC)),
        Err(Ok(Error::InvalidLimits))
    );
    assert_eq!(ctx.wallet.get_state(), before);
}
