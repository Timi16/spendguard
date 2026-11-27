//! The spending rules, as pure functions.
//!
//! Nothing in this module reads or writes contract storage, calls another
//! contract, or needs an `Env`. That keeps the rules easy to test exhaustively
//! and lets a future account-style wallet reuse them unchanged.

use crate::errors::Error;

/// Seconds in one UTC calendar day. Unix time has no leap seconds, so integer
/// division by this value gives the UTC day number.
pub const DAY_SECS: u64 = 86_400;

/// Shortest delay a vault may be created with.
pub const MIN_DELAY_SECS: u64 = 60;
/// Longest delay a vault may be created with (7 days).
pub const MAX_DELAY_SECS: u64 = 7 * DAY_SECS;

/// UTC day number of a ledger timestamp.
pub fn day_of(timestamp: u64) -> u64 {
    timestamp / DAY_SECS
}

/// Timestamp of the next 00:00:00 UTC after `timestamp`.
pub fn resets_at(timestamp: u64) -> u64 {
    (day_of(timestamp) + 1).saturating_mul(DAY_SECS)
}

/// The limits and recipient mode in force for a payment.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rules {
    pub tx_limit: i128,
    pub daily_limit: i128,
    pub restrict: bool,
}

/// Spending recorded for one UTC day.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Spend {
    pub day: u64,
    pub spent: i128,
}

/// A proposed payment, reduced to the facts the rules need.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Request {
    pub amount: i128,
    pub balance: i128,
    pub to_is_self: bool,
    pub to_is_approved: bool,
}

/// Amount already spent on `today`. A record from an earlier day counts as zero:
/// this is the whole daily reset.
pub fn spent_on(stored: Spend, today: u64) -> i128 {
    if stored.day == today {
        stored.spent
    } else {
        0
    }
}

/// Allowance left for the UTC day containing `now`. Never negative, even if the
/// daily limit was lowered below what was already spent.
pub fn remaining(rules: &Rules, stored: Spend, now: u64) -> i128 {
    let spent = spent_on(stored, day_of(now));
    rules.daily_limit.saturating_sub(spent).max(0)
}

/// Checks a payment against every rule and returns the spending record to store
/// if it is allowed.
///
/// The checks run in a fixed order and the first failure is returned:
/// amount, self-transfer, per-payment limit, daily limit, recipient, balance.
pub fn evaluate(rules: &Rules, stored: Spend, now: u64, req: &Request) -> Result<Spend, Error> {
    if req.amount <= 0 {
        return Err(Error::InvalidAmount);
    }
    if req.to_is_self {
        return Err(Error::SelfTransfer);
    }
    if req.amount > rules.tx_limit {
        return Err(Error::ExceedsTxLimit);
    }
    let today = day_of(now);
    let total = spent_on(stored, today)
        .checked_add(req.amount)
        .ok_or(Error::Overflow)?;
    if total > rules.daily_limit {
        return Err(Error::ExceedsDailyLimit);
    }
    if rules.restrict && !req.to_is_approved {
        return Err(Error::RecipientNotApproved);
    }
    if req.amount > req.balance {
        return Err(Error::InsufficientBalance);
    }
    Ok(Spend {
        day: today,
        spent: total,
    })
}

/// Limits must be positive and the per-payment limit cannot exceed the daily limit.
pub fn validate_limits(tx_limit: i128, daily_limit: i128) -> Result<(), Error> {
    if tx_limit <= 0 || daily_limit <= 0 || tx_limit > daily_limit {
        return Err(Error::InvalidLimits);
    }
    Ok(())
}

pub fn validate_delay(delay_secs: u64) -> Result<(), Error> {
    if !(MIN_DELAY_SECS..=MAX_DELAY_SECS).contains(&delay_secs) {
        return Err(Error::InvalidDelay);
    }
    Ok(())
}

/// How a limits request is divided between "now" and "after the delay".
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LimitsChange {
    /// Per-payment limit in force immediately.
    pub now_tx: i128,
    /// Daily limit in force immediately.
    pub now_daily: i128,
    /// True if any part of the request raises a limit and must wait.
    pub queued: bool,
}

/// Splits a limits request: a lowered limit applies now, a raised limit waits.
///
/// Both the current pair and the requested pair satisfy `tx <= daily`, so the
/// pair in force in between (the minimum of each) satisfies it too.
pub fn split_limits(cur_tx: i128, cur_daily: i128, req_tx: i128, req_daily: i128) -> LimitsChange {
    LimitsChange {
        now_tx: cur_tx.min(req_tx),
        now_daily: cur_daily.min(req_daily),
        queued: req_tx > cur_tx || req_daily > cur_daily,
    }
}
