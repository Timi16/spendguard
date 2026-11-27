//! Events. Together they carry every field the app needs to rebuild the
//! vault's confirmed history without any other data source.
//!
//! For a change that applies immediately, `effective_at` equals the ledger time
//! of the transaction. For a change that has to wait, it is the time at which
//! the change comes into force unless it is cancelled first.

use soroban_sdk::{contractevent, Address};

use crate::types::PendingKind;

/// A payment left the vault.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    #[topic]
    pub to: Address,
    pub amount: i128,
    /// UTC day number the payment counted towards.
    pub day: u64,
    /// Total spent on that day, including this payment.
    pub spent_today: i128,
}

/// The owner requested new limits.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LimitsSet {
    /// Limits in force right after this transaction.
    pub active_tx_limit: i128,
    pub active_daily_limit: i128,
    /// Limits the owner asked for.
    pub target_tx_limit: i128,
    pub target_daily_limit: i128,
    pub effective_at: u64,
}

/// The owner turned approved-recipients mode on or off.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RestrictSet {
    pub enabled: bool,
    pub effective_at: u64,
}

/// The owner asked to approve a recipient.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecipientAdded {
    #[topic]
    pub addr: Address,
    pub effective_at: u64,
}

/// The owner removed a recipient (approved or still waiting).
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecipientRemoved {
    #[topic]
    pub addr: Address,
}

/// The owner cancelled a change that was waiting out the delay.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingCancelled {
    pub kind: PendingKind,
}
