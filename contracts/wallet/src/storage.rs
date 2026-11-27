//! Storage layout and the single place where pending changes come into force.
//!
//! Everything lives in instance storage. All of it is small and bounded (at
//! most 20 recipients and 5 waiting recipients), it is needed on every call,
//! and keeping it in one entry means there is exactly one lifetime to extend.

use soroban_sdk::{contracttype, Address, Env, Vec};

use crate::policy::{Rules, Spend};
use crate::types::{Config, Daily, Pending};

/// About one day of ledgers at 5 seconds each.
const DAY_IN_LEDGERS: u32 = 17_280;
/// Extend the vault's lifetime to 30 days whenever it drops below 29.
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;
const TTL_THRESHOLD: u32 = TTL_EXTEND_TO - DAY_IN_LEDGERS;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    Daily,
    Recipients,
    Pending,
}

/// The whole vault state, loaded once per call.
#[derive(Clone)]
pub struct State {
    pub cfg: Config,
    pub daily: Daily,
    pub recipients: Vec<Address>,
    pub pending: Pending,
}

impl State {
    pub fn load(env: &Env) -> State {
        let s = env.storage().instance();
        // The constructor writes all four keys, so they exist for any call
        // that reaches a deployed vault.
        State {
            cfg: s.get(&DataKey::Config).unwrap(),
            daily: s.get(&DataKey::Daily).unwrap(),
            recipients: s.get(&DataKey::Recipients).unwrap(),
            pending: s.get(&DataKey::Pending).unwrap(),
        }
    }

    pub fn save(&self, env: &Env) {
        let s = env.storage().instance();
        s.set(&DataKey::Config, &self.cfg);
        s.set(&DataKey::Daily, &self.daily);
        s.set(&DataKey::Recipients, &self.recipients);
        s.set(&DataKey::Pending, &self.pending);
    }

    /// Brings every pending change whose delay has passed into force.
    ///
    /// Every entrypoint and every view calls this before looking at the rules,
    /// so "which policy is in force right now" is decided in one place only.
    /// Views call it on a copy and never save.
    pub fn resolve(&mut self, env: &Env, now: u64) {
        if let Some(limits) = self.pending.limits.first() {
            if limits.effective_at <= now {
                self.cfg.tx_limit = limits.tx_limit;
                self.cfg.daily_limit = limits.daily_limit;
                self.pending.limits = Vec::new(env);
            }
        }
        if let Some(at) = self.pending.unrestrict_at {
            if at <= now {
                self.cfg.restrict = false;
                self.pending.unrestrict_at = None;
            }
        }
        let mut waiting = Vec::new(env);
        for p in self.pending.recipients.iter() {
            if p.effective_at <= now {
                self.recipients.push_back(p.addr);
            } else {
                waiting.push_back(p);
            }
        }
        self.pending.recipients = waiting;
    }

    pub fn rules(&self) -> Rules {
        Rules {
            tx_limit: self.cfg.tx_limit,
            daily_limit: self.cfg.daily_limit,
            restrict: self.cfg.restrict,
        }
    }

    pub fn spend(&self) -> Spend {
        Spend {
            day: self.daily.day,
            spent: self.daily.spent,
        }
    }
}

/// Keeps the vault (its code and its data) from expiring.
pub fn bump(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}
