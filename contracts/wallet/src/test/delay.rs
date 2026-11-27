//! Tighten at once, loosen after the delay.

use super::*;
use crate::{Error, PendingKind, PendingLimits, MAX_PENDING_RECIPIENTS};

#[test]
fn lowering_a_limit_applies_in_the_same_transaction() {
    let ctx = setup();
    ctx.wallet.set_limits(&(20 * USDC), &(100 * USDC));

    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 20 * USDC);
    assert_eq!(s.daily_limit, 100 * USDC);
    assert_eq!(s.pending_limits.len(), 0);
}

#[test]
fn raising_a_limit_waits_out_the_delay() {
    let ctx = setup();
    let to = ctx.someone();
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));

    // Nothing has changed yet, and the request is visible.
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 50 * USDC);
    assert_eq!(s.daily_limit, 200 * USDC);
    assert_eq!(
        s.pending_limits,
        Vec::from_array(
            &ctx.env,
            [PendingLimits {
                tx_limit: 100 * USDC,
                daily_limit: 500 * USDC,
                effective_at: T0 + DELAY,
            }]
        )
    );

    // One second before the delay ends: the old limit is enforced.
    ctx.set_time(T0 + DELAY - 1);
    assert_eq!(ctx.wallet.get_state().tx_limit, 50 * USDC);
    assert_eq!(
        ctx.wallet.try_transfer(&to, &(75 * USDC)),
        Err(Ok(Error::ExceedsTxLimit))
    );

    // When the delay ends: the new limits are in force, with no further
    // transaction from the owner.
    ctx.set_time(T0 + DELAY);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 100 * USDC);
    assert_eq!(s.daily_limit, 500 * USDC);
    assert_eq!(s.remaining_today, 500 * USDC);
    assert_eq!(s.pending_limits.len(), 0);
    ctx.wallet.transfer(&to, &(75 * USDC));
    assert_eq!(ctx.balance(&to), 75 * USDC);
}

#[test]
fn mixed_request_lowers_now_and_raises_later() {
    let ctx = setup(); // 50 / 200
                       // Lower the daily limit to 150, raise the per-payment limit to 150.
    ctx.wallet.set_limits(&(150 * USDC), &(150 * USDC));

    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 50 * USDC); // the raise waits
    assert_eq!(s.daily_limit, 150 * USDC); // the cut is immediate
    assert!(s.tx_limit <= s.daily_limit);
    assert_eq!(s.pending_limits.get(0).unwrap().effective_at, T0 + DELAY);

    ctx.advance(DELAY);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 150 * USDC);
    assert_eq!(s.daily_limit, 150 * USDC);

    // The other way round: cut the per-payment limit, raise the daily limit.
    ctx.wallet.set_limits(&(10 * USDC), &(900 * USDC));
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 10 * USDC);
    assert_eq!(s.daily_limit, 150 * USDC);
    ctx.advance(DELAY);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 10 * USDC);
    assert_eq!(s.daily_limit, 900 * USDC);
}

#[test]
fn a_new_limits_request_replaces_the_old_one_and_restarts_the_clock() {
    let ctx = setup();
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    ctx.advance(DELAY - 10);
    ctx.wallet.set_limits(&(80 * USDC), &(300 * USDC));

    let second_request_at = T0 + DELAY - 10;
    assert_eq!(
        ctx.wallet.get_state().pending_limits,
        Vec::from_array(
            &ctx.env,
            [PendingLimits {
                tx_limit: 80 * USDC,
                daily_limit: 300 * USDC,
                effective_at: second_request_at + DELAY,
            }]
        )
    );

    // The first request's time passes: nothing happens.
    ctx.set_time(T0 + DELAY);
    assert_eq!(ctx.wallet.get_state().tx_limit, 50 * USDC);

    ctx.set_time(second_request_at + DELAY);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 80 * USDC);
    assert_eq!(s.daily_limit, 300 * USDC);
}

/// Asking for stricter limits while a raise is waiting drops the raise.
#[test]
fn a_tightening_request_drops_a_waiting_raise() {
    let ctx = setup();
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    ctx.wallet.set_limits(&(40 * USDC), &(200 * USDC));

    assert_eq!(ctx.wallet.get_state().pending_limits.len(), 0);
    ctx.advance(10 * DELAY);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 40 * USDC);
    assert_eq!(s.daily_limit, 200 * USDC);
}

#[test]
fn an_applied_raise_is_saved_by_the_next_transaction() {
    let ctx = setup();
    let to = ctx.someone();
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    ctx.advance(DELAY);
    ctx.wallet.transfer(&to, &(75 * USDC));

    // Go back in time: the raise stays, because the transfer stored it.
    ctx.set_time(T0 + 1);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 100 * USDC);
    assert_eq!(s.pending_limits.len(), 0);
}

#[test]
fn adding_a_recipient_waits_out_the_delay() {
    let env = new_env();
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            ..Setup::default()
        },
    );
    let r = ctx.someone();
    ctx.wallet.add_recipient(&r);

    let s = ctx.wallet.get_state();
    assert_eq!(s.recipients.len(), 0);
    assert_eq!(s.pending_recipients.len(), 1);
    assert_eq!(s.pending_recipients.get(0).unwrap().addr, r);
    assert_eq!(
        s.pending_recipients.get(0).unwrap().effective_at,
        T0 + DELAY
    );
    assert!(!ctx.wallet.is_approved(&r));

    ctx.set_time(T0 + DELAY - 1);
    assert!(!ctx.wallet.is_approved(&r));
    assert_eq!(
        ctx.wallet.try_transfer(&r, &USDC),
        Err(Ok(Error::RecipientNotApproved))
    );

    ctx.set_time(T0 + DELAY);
    assert!(ctx.wallet.is_approved(&r)); // the view shows it without a write
    let s = ctx.wallet.get_state();
    assert_eq!(s.recipients, to_vec(&env, core::slice::from_ref(&r)));
    assert_eq!(s.pending_recipients.len(), 0);
    ctx.wallet.transfer(&r, &USDC);
    assert_eq!(ctx.balance(&r), USDC);
}

/// Adding a recipient waits even while the restriction is off, so the list
/// cannot be filled in quietly before the restriction is turned on.
#[test]
fn adding_a_recipient_waits_even_when_the_restriction_is_off() {
    let ctx = setup();
    let r = ctx.someone();
    ctx.wallet.add_recipient(&r);
    assert!(!ctx.wallet.is_approved(&r));
    ctx.advance(DELAY);
    assert!(ctx.wallet.is_approved(&r));
}

#[test]
fn removing_a_waiting_recipient_cancels_the_addition() {
    let ctx = setup();
    let r = ctx.someone();
    ctx.wallet.add_recipient(&r);
    ctx.wallet.remove_recipient(&r);

    assert_eq!(ctx.wallet.get_state().pending_recipients.len(), 0);
    ctx.advance(10 * DELAY);
    assert!(!ctx.wallet.is_approved(&r));
}

#[test]
fn turning_the_restriction_off_waits_and_turning_it_on_clears_the_wait() {
    let env = new_env();
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            ..Setup::default()
        },
    );
    let stranger = ctx.someone();

    ctx.wallet.set_restriction(&false);
    let s = ctx.wallet.get_state();
    assert!(s.restrict);
    assert_eq!(s.pending_unrestrict_at, Some(T0 + DELAY));
    ctx.set_time(T0 + DELAY - 1);
    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &USDC),
        Err(Ok(Error::RecipientNotApproved))
    );

    // Turning it on again cancels the waiting "off".
    ctx.wallet.set_restriction(&true);
    assert_eq!(ctx.wallet.get_state().pending_unrestrict_at, None);
    ctx.advance(10 * DELAY);
    assert!(ctx.wallet.get_state().restrict);

    // Ask again and let it run out.
    let asked_at = ctx.env.ledger().timestamp();
    ctx.wallet.set_restriction(&false);
    ctx.set_time(asked_at + DELAY);
    let s = ctx.wallet.get_state();
    assert!(!s.restrict);
    assert_eq!(s.pending_unrestrict_at, None);
    ctx.wallet.transfer(&stranger, &USDC);
}

#[test]
fn asking_for_off_when_already_off_changes_nothing() {
    let ctx = setup();
    ctx.wallet.set_restriction(&false);
    let s = ctx.wallet.get_state();
    assert!(!s.restrict);
    assert_eq!(s.pending_unrestrict_at, None);
}

#[test]
fn each_kind_of_pending_change_can_be_cancelled() {
    let env = new_env();
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            ..Setup::default()
        },
    );
    let r1 = ctx.someone();
    let r2 = ctx.someone();
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    ctx.wallet.set_restriction(&false);
    ctx.wallet.add_recipient(&r1);
    ctx.wallet.add_recipient(&r2);

    ctx.wallet.cancel_pending(&PendingKind::Limits);
    ctx.wallet.cancel_pending(&PendingKind::Unrestrict);
    ctx.wallet
        .cancel_pending(&PendingKind::Recipient(r1.clone()));

    let s = ctx.wallet.get_state();
    assert_eq!(s.pending_limits.len(), 0);
    assert_eq!(s.pending_unrestrict_at, None);
    assert_eq!(s.pending_recipients.len(), 1);

    // Only the change that was not cancelled comes into force.
    ctx.advance(10 * DELAY);
    let s = ctx.wallet.get_state();
    assert_eq!(s.tx_limit, 50 * USDC);
    assert_eq!(s.daily_limit, 200 * USDC);
    assert!(s.restrict);
    assert_eq!(s.recipients, to_vec(&env, &[r2]));
}

#[test]
fn cancelling_when_nothing_is_pending_fails() {
    let ctx = setup();
    assert_eq!(
        ctx.wallet.try_cancel_pending(&PendingKind::Limits),
        Err(Ok(Error::NothingPending))
    );
    assert_eq!(
        ctx.wallet.try_cancel_pending(&PendingKind::Unrestrict),
        Err(Ok(Error::NothingPending))
    );
    assert_eq!(
        ctx.wallet
            .try_cancel_pending(&PendingKind::Recipient(ctx.someone())),
        Err(Ok(Error::NothingPending))
    );
}

/// Once the delay has passed the change is in force and can no longer be cancelled.
#[test]
fn a_change_that_has_come_into_force_cannot_be_cancelled() {
    let ctx = setup();
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    ctx.advance(DELAY);
    assert_eq!(
        ctx.wallet.try_cancel_pending(&PendingKind::Limits),
        Err(Ok(Error::NothingPending))
    );
    assert_eq!(ctx.wallet.get_state().tx_limit, 100 * USDC);
}

#[test]
fn only_a_few_recipients_can_wait_at_once() {
    let ctx = setup();
    for _ in 0..MAX_PENDING_RECIPIENTS {
        ctx.wallet.add_recipient(&ctx.someone());
    }
    assert_eq!(
        ctx.wallet.try_add_recipient(&ctx.someone()),
        Err(Ok(Error::PendingListFull))
    );
    // Once they are approved there is room again.
    ctx.advance(DELAY);
    ctx.wallet.add_recipient(&ctx.someone());
}

/// The delay is fixed at creation: the contract has no function that takes a
/// new delay, and every policy call leaves it untouched.
#[test]
fn delay_never_changes() {
    let ctx = setup();
    ctx.wallet.set_limits(&(10 * USDC), &(20 * USDC));
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    ctx.wallet.set_restriction(&true);
    ctx.wallet.set_restriction(&false);
    ctx.wallet.add_recipient(&ctx.someone());
    ctx.advance(10 * DELAY);
    ctx.wallet.transfer(&ctx.someone(), &USDC);
    assert_eq!(ctx.wallet.get_state().delay_secs, DELAY);
}

/// Moving to a new vault needs no special exit function. The owner asks for
/// limits equal to the balance, waits the delay, and pays the new vault: the
/// same time whatever the balance.
#[test]
fn funds_can_be_moved_to_a_new_vault_through_the_rules() {
    let env = new_env();
    let old = setup_with(
        &env,
        Setup {
            restrict: true,
            ..Setup::default()
        },
    );
    let new = setup_with(
        &env,
        Setup {
            funding: 0,
            ..Setup::default()
        },
    );
    let balance = old.vault_balance();
    assert_eq!(balance, 1_000 * USDC);

    old.wallet.set_limits(&balance, &balance);
    old.wallet.add_recipient(&new.wallet.address);

    // Before the delay ends, the exit is not possible.
    old.set_time(T0 + DELAY - 1);
    assert!(old
        .wallet
        .try_transfer(&new.wallet.address, &balance)
        .is_err());

    old.set_time(T0 + DELAY);
    old.wallet.transfer(&new.wallet.address, &balance);
    assert_eq!(old.vault_balance(), 0);
    assert_eq!(old.usdc.balance(&new.wallet.address), balance);
}
