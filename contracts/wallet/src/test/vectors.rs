//! Runs the shared policy vectors against the contract's rules.
//!
//! The web app shows a preview of the rules before anything is signed. That
//! preview is a second implementation, in TypeScript, and it runs these same
//! vectors in its own tests, so the two cannot drift apart unnoticed.

extern crate std;

use serde::Deserialize;

use crate::policy::{self, Request, Rules, Spend};

#[derive(Deserialize)]
struct Vector {
    name: std::string::String,
    tx_limit: std::string::String,
    daily_limit: std::string::String,
    restrict: bool,
    stored_day: u64,
    stored_spent: std::string::String,
    now: u64,
    amount: std::string::String,
    balance: std::string::String,
    to_is_self: bool,
    to_is_approved: bool,
    /// "ok" or the name of the error.
    expect: std::string::String,
    /// Total recorded for the day after an allowed payment.
    expect_spent: Option<std::string::String>,
    /// Allowance left for the day before the payment is attempted.
    expect_remaining_before: std::string::String,
}

fn num(s: &str) -> i128 {
    s.parse().unwrap()
}

#[test]
fn shared_policy_vectors() {
    let vectors: std::vec::Vec<Vector> = serde_json::from_str(include_str!(
        "../../../../packages/test-vectors/policy-vectors.json"
    ))
    .unwrap();
    assert!(vectors.len() >= 30, "expected the full vector set");

    for v in vectors {
        let rules = Rules {
            tx_limit: num(&v.tx_limit),
            daily_limit: num(&v.daily_limit),
            restrict: v.restrict,
        };
        let stored = Spend {
            day: v.stored_day,
            spent: num(&v.stored_spent),
        };
        let req = Request {
            amount: num(&v.amount),
            balance: num(&v.balance),
            to_is_self: v.to_is_self,
            to_is_approved: v.to_is_approved,
        };

        assert_eq!(
            policy::remaining(&rules, stored, v.now),
            num(&v.expect_remaining_before),
            "{}: remaining before",
            v.name
        );
        match policy::evaluate(&rules, stored, v.now, &req) {
            Ok(next) => {
                assert_eq!(v.expect, "ok", "{}", v.name);
                assert_eq!(next.day, policy::day_of(v.now), "{}", v.name);
                assert_eq!(
                    next.spent,
                    num(v.expect_spent.as_deref().unwrap()),
                    "{}: spent after",
                    v.name
                );
            }
            Err(e) => assert_eq!(std::format!("{e:?}"), v.expect, "{}", v.name),
        }
    }
}
