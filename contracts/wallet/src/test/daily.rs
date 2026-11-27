//! The daily limit, its UTC calendar-day reset, and the guarantee that a
//! failed payment never counts as spending.

use super::*;
use crate::{Error, SpendGuardWallet, SpendGuardWalletClient};

#[test]
fn spending_accumulates_until_the_daily_limit() {
    let ctx = setup(); // 50 per payment, 200 per day
    let to = ctx.someone();

    for n in 1..=3 {
        ctx.wallet.transfer(&to, &(50 * USDC));
        let s = ctx.wallet.get_state();
        assert_eq!(s.spent_today, n * 50 * USDC);
        assert_eq!(s.remaining_today, (200 - n * 50) * USDC);
        assert_eq!(ctx.wallet.remaining_today(), (200 - n * 50) * USDC);
    }
    ctx.wallet.transfer(&to, &(30 * USDC));
    assert_eq!(ctx.wallet.remaining_today(), 20 * USDC);

    // 180 spent. 30 more would make 210.
    assert_eq!(
        ctx.wallet.try_transfer(&to, &(30 * USDC)),
        Err(Ok(Error::ExceedsDailyLimit))
    );
    assert_eq!(
        ctx.wallet.try_transfer(&to, &(20 * USDC + 1)),
        Err(Ok(Error::ExceedsDailyLimit))
    );
    // Exactly the remaining 20 is allowed.
    ctx.wallet.transfer(&to, &(20 * USDC));
    assert_eq!(ctx.wallet.get_state().spent_today, 200 * USDC);
    assert_eq!(ctx.wallet.remaining_today(), 0);
    assert_eq!(ctx.balance(&to), 200 * USDC);

    // Nothing more today, not even the smallest unit.
    assert_eq!(
        ctx.wallet.try_transfer(&to, &1),
        Err(Ok(Error::ExceedsDailyLimit))
    );
}

#[test]
fn rejected_payments_do_not_count_as_spending() {
    let env = new_env();
    let ctx = setup_with(
        &env,
        Setup {
            restrict: true,
            ..Setup::default()
        },
    );
    let stranger = ctx.someone();
    ctx.wallet.add_recipient(&ctx.someone()); // not active yet, irrelevant here
    let before = ctx.wallet.get_state();

    assert!(ctx.wallet.try_transfer(&stranger, &0).is_err());
    assert!(ctx.wallet.try_transfer(&stranger, &(75 * USDC)).is_err());
    assert!(ctx.wallet.try_transfer(&stranger, &(10 * USDC)).is_err());
    assert!(ctx
        .wallet
        .try_transfer(&ctx.wallet.address, &(10 * USDC))
        .is_err());

    let after = ctx.wallet.get_state();
    assert_eq!(after.spent_today, 0);
    assert_eq!(after.remaining_today, before.remaining_today);
    assert_eq!(after.balance, before.balance);
}

/// The spending record is written before the token is called. If the token
/// call then fails, the whole transaction is undone, including the record.
#[test]
fn failure_after_recording_the_spend_undoes_the_record() {
    let env = new_env();
    let trap_token = env.register(TrapToken, ());
    let owner = Address::generate(&env);
    let wallet_id = env.register(
        SpendGuardWallet,
        (
            owner,
            trap_token,
            50 * USDC,
            200 * USDC,
            false,
            Vec::<Address>::new(&env),
            DELAY,
        ),
    );
    let wallet = SpendGuardWalletClient::new(&env, &wallet_id);
    let to = Address::generate(&env);

    // Every rule passes, so the vault records the spend and calls the token,
    // which fails.
    assert!(wallet.try_transfer(&to, &(30 * USDC)).is_err());
    assert_eq!(wallet.get_state().spent_today, 0);
    assert_eq!(wallet.remaining_today(), 200 * USDC);

    // Repeating it never uses up the allowance.
    for _ in 0..10 {
        assert!(wallet.try_transfer(&to, &(50 * USDC)).is_err());
    }
    assert_eq!(wallet.remaining_today(), 200 * USDC);
}

#[test]
fn allowance_resets_at_utc_midnight_not_after_24_hours() {
    let ctx = setup();
    let to = ctx.someone();
    let midnight = 20_001 * DAY;

    // Spend the whole allowance late in the day.
    ctx.set_time(midnight - 3_600);
    for _ in 0..4 {
        ctx.wallet.transfer(&to, &(50 * USDC));
    }

    // One second before midnight: still blocked.
    ctx.set_time(midnight - 1);
    assert_eq!(ctx.wallet.remaining_today(), 0);
    assert_eq!(ctx.wallet.get_state().day, 20_000);
    assert_eq!(
        ctx.wallet.try_transfer(&to, &USDC),
        Err(Ok(Error::ExceedsDailyLimit))
    );

    // At 00:00:00 UTC, one hour after the first payment: the full allowance
    // is back. A rolling 24-hour window would still be blocking.
    ctx.set_time(midnight);
    let s = ctx.wallet.get_state();
    assert_eq!(s.day, 20_001);
    assert_eq!(s.spent_today, 0);
    assert_eq!(s.remaining_today, 200 * USDC);
    assert_eq!(s.resets_at, 20_002 * DAY);
    ctx.wallet.transfer(&to, &(50 * USDC));
    assert_eq!(ctx.wallet.get_state().spent_today, 50 * USDC);
    assert_eq!(ctx.balance(&to), 250 * USDC);
}

/// A day's allowance cannot be carried over, and spending late on one day
/// does not reduce the next day's allowance.
#[test]
fn each_utc_day_has_its_own_allowance() {
    let ctx = setup();
    let to = ctx.someone();

    ctx.wallet.transfer(&to, &(50 * USDC)); // day 20,000: 50 of 200 used
    ctx.set_time(20_001 * DAY + 5);
    for _ in 0..4 {
        ctx.wallet.transfer(&to, &(50 * USDC));
    }
    // The unused 150 from the day before did not carry over.
    assert_eq!(
        ctx.wallet.try_transfer(&to, &USDC),
        Err(Ok(Error::ExceedsDailyLimit))
    );
}

#[test]
fn reading_the_allowance_after_midnight_does_not_write() {
    let ctx = setup();
    let to = ctx.someone();
    ctx.wallet.transfer(&to, &(50 * USDC));

    ctx.set_time(20_001 * DAY);
    // Read several times, then go back before midnight: the earlier day's
    // record is still there, so the reads changed nothing.
    assert_eq!(ctx.wallet.remaining_today(), 200 * USDC);
    assert_eq!(ctx.wallet.get_state().spent_today, 0);
    ctx.set_time(20_001 * DAY - 1);
    assert_eq!(ctx.wallet.get_state().spent_today, 50 * USDC);
    assert_eq!(ctx.wallet.remaining_today(), 150 * USDC);
}

#[test]
fn allowance_resets_after_skipping_several_days() {
    let ctx = setup();
    let to = ctx.someone();
    for _ in 0..4 {
        ctx.wallet.transfer(&to, &(50 * USDC));
    }

    ctx.set_time(20_009 * DAY + 12 * 3_600);
    assert_eq!(ctx.wallet.remaining_today(), 200 * USDC);
    ctx.wallet.transfer(&to, &(50 * USDC));
    let s = ctx.wallet.get_state();
    assert_eq!(s.day, 20_009);
    assert_eq!(s.spent_today, 50 * USDC);
}

#[test]
fn lowering_the_daily_limit_below_todays_spending_leaves_nothing() {
    let ctx = setup();
    let to = ctx.someone();
    for _ in 0..3 {
        ctx.wallet.transfer(&to, &(50 * USDC));
    }

    ctx.wallet.set_limits(&(50 * USDC), &(100 * USDC));
    let s = ctx.wallet.get_state();
    assert_eq!(s.spent_today, 150 * USDC);
    assert_eq!(s.remaining_today, 0); // never negative
    assert_eq!(
        ctx.wallet.try_transfer(&to, &USDC),
        Err(Ok(Error::ExceedsDailyLimit))
    );

    // The next day the new, lower limit applies in full.
    ctx.set_time(20_001 * DAY);
    assert_eq!(ctx.wallet.remaining_today(), 100 * USDC);
}

/// The daily limit is enforced on the total, whoever the payments go to.
#[test]
fn daily_limit_counts_all_recipients_together() {
    let ctx = setup();
    for _ in 0..4 {
        ctx.wallet.transfer(&ctx.someone(), &(50 * USDC));
    }
    assert_eq!(
        ctx.wallet.try_transfer(&ctx.someone(), &USDC),
        Err(Ok(Error::ExceedsDailyLimit))
    );
}
