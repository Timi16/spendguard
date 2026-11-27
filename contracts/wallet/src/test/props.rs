//! Property tests for the two promises the vault makes:
//!
//! 1. In any UTC day, the payments that succeed never add up to more than the
//!    daily limit, and no single one exceeds the per-payment limit.
//! 2. A change that loosens the rules is never in force sooner than the delay
//!    after it was requested.

use proptest::prelude::*;

use super::*;
use crate::policy::{self, Request, Rules, Spend};
use crate::Error;

proptest! {
    #![proptest_config(ProptestConfig::with_cases(512))]

    /// Promise 1, on the pure rules, over long random payment sequences.
    #[test]
    fn daily_and_per_payment_limits_always_hold(
        tx_limit in 1i128..1_000,
        extra in 0i128..5_000,
        restrict in any::<bool>(),
        start in 0u64..4_000_000_000,
        steps in prop::collection::vec(
            (0u64..40_000, -50i128..1_500, any::<bool>(), any::<bool>(), 0i128..3_000),
            1..120,
        ),
    ) {
        let rules = Rules { tx_limit, daily_limit: tx_limit + extra, restrict };
        let mut stored = Spend { day: policy::day_of(start), spent: 0 };
        let mut now = start;
        let mut totals: std::collections::BTreeMap<u64, i128> = Default::default();

        for (dt, amount, to_is_self, to_is_approved, balance) in steps {
            now += dt;
            let req = Request { amount, balance, to_is_self, to_is_approved };
            match policy::evaluate(&rules, stored, now, &req) {
                Ok(next) => {
                    prop_assert!(amount > 0);
                    prop_assert!(amount <= rules.tx_limit);
                    prop_assert!(amount <= balance);
                    prop_assert!(!to_is_self);
                    prop_assert!(!restrict || to_is_approved);
                    let day = policy::day_of(now);
                    let total = totals.entry(day).or_insert(0);
                    *total += amount;
                    prop_assert!(*total <= rules.daily_limit);
                    prop_assert_eq!(next, Spend { day, spent: *total });
                    stored = next;
                }
                Err(_) => {
                    // A rejected payment leaves the record exactly as it was.
                }
            }
            prop_assert!(policy::remaining(&rules, stored, now) >= 0);
            prop_assert!(policy::remaining(&rules, stored, now) <= rules.daily_limit);
        }
    }

    /// The reset happens exactly at multiples of 86,400 seconds.
    #[test]
    fn reset_is_exactly_at_utc_midnight(day in 1u64..50_000_000, offset in 0u64..DAY) {
        let rules = Rules { tx_limit: 100, daily_limit: 100, restrict: false };
        let req = Request { amount: 100, balance: 1_000, to_is_self: false, to_is_approved: false };
        let at = day * DAY + offset;
        let full = policy::evaluate(&rules, Spend { day: 0, spent: 0 }, at, &req).unwrap();

        // Any later moment of the same UTC day: nothing left.
        prop_assert_eq!(
            policy::evaluate(&rules, full, day * DAY + DAY - 1, &req),
            Err(Error::ExceedsDailyLimit)
        );
        prop_assert_eq!(policy::remaining(&rules, full, day * DAY + DAY - 1), 0);
        // The first second of the next UTC day: everything is back.
        prop_assert_eq!(policy::remaining(&rules, full, (day + 1) * DAY), 100);
        prop_assert!(policy::evaluate(&rules, full, (day + 1) * DAY, &req).is_ok());
        prop_assert_eq!(policy::resets_at(at), (day + 1) * DAY);
    }
}

#[derive(Clone, Debug)]
enum Op {
    SetLimits(i128, i128),
    CancelLimits,
    Wait(u64),
}

fn op() -> impl Strategy<Value = Op> {
    prop_oneof![
        3 => (1i128..400, 0i128..400).prop_map(|(tx, extra)| Op::SetLimits(tx * USDC, (tx + extra) * USDC)),
        1 => Just(Op::CancelLimits),
        4 => (0u64..2 * DELAY).prop_map(Op::Wait),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(96))]

    /// Promise 2, on the real contract. Whenever a limit in force is seen to
    /// have gone up, there must be a request for exactly that value made at
    /// least `DELAY` seconds earlier.
    #[test]
    fn limits_never_rise_sooner_than_the_delay(ops in prop::collection::vec(op(), 1..40)) {
        let ctx = setup();
        // (time requested, tx limit, daily limit)
        let mut requests: std::vec::Vec<(u64, i128, i128)> = std::vec![];
        let mut seen = ctx.wallet.get_state();

        for op in ops {
            match op {
                Op::SetLimits(tx, daily) => {
                    ctx.wallet.set_limits(&tx, &daily);
                    requests.push((ctx.env.ledger().timestamp(), tx, daily));
                }
                Op::CancelLimits => {
                    let _ = ctx.wallet.try_cancel_pending(&crate::PendingKind::Limits);
                }
                Op::Wait(secs) => ctx.advance(secs),
            }

            let s = ctx.wallet.get_state();
            let now = s.ledger_time;
            prop_assert!(s.tx_limit > 0 && s.tx_limit <= s.daily_limit);
            if s.tx_limit > seen.tx_limit {
                prop_assert!(
                    requests.iter().any(|(at, tx, _)| *tx == s.tx_limit && at + DELAY <= now),
                    "per-payment limit rose to {} at {} without a request old enough",
                    s.tx_limit, now
                );
            }
            if s.daily_limit > seen.daily_limit {
                prop_assert!(
                    requests.iter().any(|(at, _, daily)| *daily == s.daily_limit && at + DELAY <= now),
                    "daily limit rose to {} at {} without a request old enough",
                    s.daily_limit, now
                );
            }
            seen = s;
        }
    }
}

#[test]
fn overflow_is_reported_not_wrapped() {
    let rules = Rules {
        tx_limit: i128::MAX,
        daily_limit: i128::MAX,
        restrict: false,
    };
    let stored = Spend {
        day: 5,
        spent: i128::MAX - 10,
    };
    let req = Request {
        amount: 11,
        balance: i128::MAX,
        to_is_self: false,
        to_is_approved: false,
    };
    assert_eq!(
        policy::evaluate(&rules, stored, 5 * DAY, &req),
        Err(Error::Overflow)
    );
    // Exactly reaching the maximum is fine.
    let req = Request { amount: 10, ..req };
    assert_eq!(
        policy::evaluate(&rules, stored, 5 * DAY, &req),
        Ok(Spend {
            day: 5,
            spent: i128::MAX
        })
    );
}
