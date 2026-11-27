//! SpendGuard wallet: a vault that holds one token (USDC) and lets its owner
//! pay out of it only within the spending rules stored in this contract.
//!
//! * `transfer` is the only function that moves funds, and it checks every rule.
//! * There is no `approve`, no generic call-through, no withdrawal that skips
//!   the rules and no upgrade, so there is no second path for funds to leave.
//! * Changes that make the rules stricter apply at once. Changes that loosen
//!   them wait `delay_secs` and can be cancelled in the meantime.
#![no_std]
// The constructor takes the whole initial policy, which is more arguments than
// clippy allows by default. The SDK macros generate matching client functions.
#![allow(clippy::too_many_arguments)]

use soroban_sdk::{contract, contractimpl, token::TokenClient, Address, Env, Vec};

mod errors;
mod events;
pub mod policy;
mod storage;
mod types;

#[cfg(test)]
mod test;

pub use errors::Error;
pub use events::{
    LimitsSet, Payment, PendingCancelled, RecipientAdded, RecipientRemoved, RestrictSet,
};
pub use types::{
    Config, Daily, Pending, PendingKind, PendingLimits, PendingRecipient, WalletState,
};

use policy::Request;
use storage::State;

/// Contract code version, so the app can tell vault generations apart.
pub const VERSION: u32 = 1;
/// Most recipients a vault can hold, counting those still waiting.
pub const MAX_RECIPIENTS: u32 = 20;
/// Most recipients that can be waiting out the delay at once.
pub const MAX_PENDING_RECIPIENTS: u32 = 5;

#[contract]
pub struct SpendGuardWallet;

#[contractimpl]
impl SpendGuardWallet {
    /// Creates the vault. The host runs this exactly once, in the same
    /// transaction that deploys the contract, so the vault can be neither
    /// initialized twice nor initialized by someone who gets in first.
    ///
    /// The rules given here apply immediately: the vault is empty at this
    /// point, so there is nothing for a delay to protect.
    pub fn __constructor(
        env: Env,
        owner: Address,
        token: Address,
        tx_limit: i128,
        daily_limit: i128,
        restrict: bool,
        recipients: Vec<Address>,
        delay_secs: u64,
    ) -> Result<(), Error> {
        policy::validate_limits(tx_limit, daily_limit)?;
        policy::validate_delay(delay_secs)?;
        if recipients.len() > MAX_RECIPIENTS {
            return Err(Error::RecipientListFull);
        }
        let me = env.current_contract_address();
        let mut unique: Vec<Address> = Vec::new(&env);
        for addr in recipients.iter() {
            if addr == me {
                return Err(Error::SelfTransfer);
            }
            if unique.contains(&addr) {
                return Err(Error::RecipientExists);
            }
            unique.push_back(addr);
        }

        let state = State {
            cfg: Config {
                owner,
                token,
                tx_limit,
                daily_limit,
                restrict,
                delay_secs,
            },
            daily: Daily {
                day: policy::day_of(env.ledger().timestamp()),
                spent: 0,
            },
            recipients: unique,
            pending: Pending {
                limits: Vec::new(&env),
                unrestrict_at: None,
                recipients: Vec::new(&env),
            },
        };
        state.save(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Pays `amount` (in token base units) from the vault to `to`.
    ///
    /// Requires the owner's authorization, then checks every rule. If any rule
    /// fails the transaction fails as a whole, so nothing is spent and nothing
    /// is recorded.
    pub fn transfer(env: Env, to: Address, amount: i128) -> Result<(), Error> {
        let mut st = State::load(&env);
        st.cfg.owner.require_auth();
        let now = env.ledger().timestamp();
        st.resolve(&env, now);

        let me = env.current_contract_address();
        let token = TokenClient::new(&env, &st.cfg.token);
        let request = Request {
            amount,
            balance: token.balance(&me),
            to_is_self: to == me,
            to_is_approved: st.recipients.contains(&to),
        };
        let spend = policy::evaluate(&st.rules(), st.spend(), now, &request)?;

        // Record the spending before calling the token. If the token call
        // fails, the whole transaction reverts and this write with it.
        st.daily = Daily {
            day: spend.day,
            spent: spend.spent,
        };
        st.save(&env);
        token.transfer(&me, &to, &amount);

        Payment {
            to,
            amount,
            day: spend.day,
            spent_today: spend.spent,
        }
        .publish(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Requests new limits. A lowered limit applies now. A raised limit waits
    /// `delay_secs`. Each call replaces any limits request still waiting.
    pub fn set_limits(env: Env, tx_limit: i128, daily_limit: i128) -> Result<(), Error> {
        let (mut st, now) = Self::authorized_state(&env);
        policy::validate_limits(tx_limit, daily_limit)?;

        let change =
            policy::split_limits(st.cfg.tx_limit, st.cfg.daily_limit, tx_limit, daily_limit);
        st.cfg.tx_limit = change.now_tx;
        st.cfg.daily_limit = change.now_daily;
        let effective_at = if change.queued {
            let at = Self::after_delay(&st, now)?;
            st.pending.limits = Vec::from_array(
                &env,
                [PendingLimits {
                    tx_limit,
                    daily_limit,
                    effective_at: at,
                }],
            );
            at
        } else {
            st.pending.limits = Vec::new(&env);
            now
        };
        st.save(&env);

        LimitsSet {
            active_tx_limit: change.now_tx,
            active_daily_limit: change.now_daily,
            target_tx_limit: tx_limit,
            target_daily_limit: daily_limit,
            effective_at,
        }
        .publish(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Turns approved-recipients mode on (now) or off (after `delay_secs`).
    pub fn set_restriction(env: Env, enabled: bool) -> Result<(), Error> {
        let (mut st, now) = Self::authorized_state(&env);

        let effective_at = if enabled || !st.cfg.restrict {
            // Turning it on, or asking for "off" when it is already off:
            // nothing loosens, so there is nothing to wait for.
            st.cfg.restrict = enabled;
            st.pending.unrestrict_at = None;
            now
        } else {
            let at = Self::after_delay(&st, now)?;
            st.pending.unrestrict_at = Some(at);
            at
        };
        st.save(&env);

        RestrictSet {
            enabled,
            effective_at,
        }
        .publish(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Asks to approve a recipient. The approval comes into force after
    /// `delay_secs`.
    pub fn add_recipient(env: Env, addr: Address) -> Result<(), Error> {
        let (mut st, now) = Self::authorized_state(&env);

        if addr == env.current_contract_address() {
            return Err(Error::SelfTransfer);
        }
        if st.recipients.contains(&addr) || st.pending.recipients.iter().any(|p| p.addr == addr) {
            return Err(Error::RecipientExists);
        }
        if st.recipients.len() + st.pending.recipients.len() >= MAX_RECIPIENTS {
            return Err(Error::RecipientListFull);
        }
        if st.pending.recipients.len() >= MAX_PENDING_RECIPIENTS {
            return Err(Error::PendingListFull);
        }
        let effective_at = Self::after_delay(&st, now)?;
        st.pending.recipients.push_back(PendingRecipient {
            addr: addr.clone(),
            effective_at,
        });
        st.save(&env);

        RecipientAdded { addr, effective_at }.publish(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Removes a recipient at once, whether approved or still waiting.
    pub fn remove_recipient(env: Env, addr: Address) -> Result<(), Error> {
        let (mut st, _) = Self::authorized_state(&env);

        if let Some(i) = st.recipients.first_index_of(&addr) {
            st.recipients.remove(i);
        } else if let Some(i) = st.pending.recipients.iter().position(|p| p.addr == addr) {
            st.pending.recipients.remove(i as u32);
        } else {
            return Err(Error::RecipientNotFound);
        }
        st.save(&env);

        RecipientRemoved { addr }.publish(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Cancels a change that is still waiting out the delay.
    pub fn cancel_pending(env: Env, kind: PendingKind) -> Result<(), Error> {
        let (mut st, _) = Self::authorized_state(&env);

        match &kind {
            PendingKind::Limits => {
                if st.pending.limits.is_empty() {
                    return Err(Error::NothingPending);
                }
                st.pending.limits = Vec::new(&env);
            }
            PendingKind::Unrestrict => {
                st.pending
                    .unrestrict_at
                    .take()
                    .ok_or(Error::NothingPending)?;
            }
            PendingKind::Recipient(addr) => {
                let i = st
                    .pending
                    .recipients
                    .iter()
                    .position(|p| &p.addr == addr)
                    .ok_or(Error::NothingPending)?;
                st.pending.recipients.remove(i as u32);
            }
        }
        st.save(&env);

        PendingCancelled { kind }.publish(&env);
        storage::bump(&env);
        Ok(())
    }

    /// Everything about the vault as of the current ledger, in one read.
    pub fn get_state(env: Env) -> WalletState {
        let (st, now) = Self::current_state(&env);
        let me = env.current_contract_address();
        let today = policy::day_of(now);
        WalletState {
            version: VERSION,
            balance: TokenClient::new(&env, &st.cfg.token).balance(&me),
            ledger_time: now,
            day: today,
            spent_today: policy::spent_on(st.spend(), today),
            remaining_today: policy::remaining(&st.rules(), st.spend(), now),
            resets_at: policy::resets_at(now),
            owner: st.cfg.owner,
            token: st.cfg.token,
            tx_limit: st.cfg.tx_limit,
            daily_limit: st.cfg.daily_limit,
            restrict: st.cfg.restrict,
            delay_secs: st.cfg.delay_secs,
            recipients: st.recipients,
            pending_limits: st.pending.limits,
            pending_unrestrict_at: st.pending.unrestrict_at,
            pending_recipients: st.pending.recipients,
        }
    }

    /// Allowance left for the current UTC day.
    pub fn remaining_today(env: Env) -> i128 {
        let (st, now) = Self::current_state(&env);
        policy::remaining(&st.rules(), st.spend(), now)
    }

    /// Whether `addr` is an approved recipient right now.
    pub fn is_approved(env: Env, addr: Address) -> bool {
        let (st, _) = Self::current_state(&env);
        st.recipients.contains(&addr)
    }

    pub fn version(_env: Env) -> u32 {
        VERSION
    }

    /// Extends the vault's lifetime on the ledger. Anyone may call it: it
    /// changes nothing else.
    pub fn bump(env: Env) {
        storage::bump(&env);
    }
}

impl SpendGuardWallet {
    /// Loads the state for an owner-only call: checks the owner's
    /// authorization and applies any pending change that is now due.
    fn authorized_state(env: &Env) -> (State, u64) {
        let mut st = State::load(env);
        st.cfg.owner.require_auth();
        let now = env.ledger().timestamp();
        st.resolve(env, now);
        (st, now)
    }

    /// Loads the state for a view, with due pending changes applied in memory
    /// only. Views never write.
    fn current_state(env: &Env) -> (State, u64) {
        let mut st = State::load(env);
        let now = env.ledger().timestamp();
        st.resolve(env, now);
        (st, now)
    }

    fn after_delay(st: &State, now: u64) -> Result<u64, Error> {
        now.checked_add(st.cfg.delay_secs).ok_or(Error::Overflow)
    }
}
