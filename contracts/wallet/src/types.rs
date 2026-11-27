use soroban_sdk::{contracttype, Address, Vec};

/// Vault settings. `owner`, `token` and `delay_secs` never change after creation.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub owner: Address,
    pub token: Address,
    /// Largest single payment, in token base units.
    pub tx_limit: i128,
    /// Largest total per UTC day, in token base units.
    pub daily_limit: i128,
    /// When true, payments may only go to approved recipients.
    pub restrict: bool,
    /// How long a change that loosens the rules must wait, in seconds.
    pub delay_secs: u64,
}

/// Spending recorded for one UTC day.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Daily {
    pub day: u64,
    pub spent: i128,
}

/// A limits request that is waiting out the delay. Holds the full requested pair.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingLimits {
    pub tx_limit: i128,
    pub daily_limit: i128,
    pub effective_at: u64,
}

/// A recipient that is waiting out the delay.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingRecipient {
    pub addr: Address,
    pub effective_at: u64,
}

/// Every change that is waiting out the delay.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pending {
    /// Empty, or exactly one request. (A list is used because the SDK cannot
    /// store an optional struct inside another struct.)
    pub limits: Vec<PendingLimits>,
    /// When approved-recipients mode will turn off, if that was requested.
    pub unrestrict_at: Option<u64>,
    pub recipients: Vec<PendingRecipient>,
}

/// Which pending change to cancel.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PendingKind {
    Limits,
    Unrestrict,
    Recipient(Address),
}

/// Everything the app needs, in one read. All values are the ones in force at
/// `ledger_time`: pending changes whose delay has passed are already applied.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WalletState {
    pub version: u32,
    pub owner: Address,
    pub token: Address,
    pub tx_limit: i128,
    pub daily_limit: i128,
    pub restrict: bool,
    pub delay_secs: u64,
    pub balance: i128,
    pub ledger_time: u64,
    /// UTC day number of `ledger_time`.
    pub day: u64,
    pub spent_today: i128,
    pub remaining_today: i128,
    /// Timestamp of the next 00:00:00 UTC.
    pub resets_at: u64,
    pub recipients: Vec<Address>,
    /// Empty, or exactly one request.
    pub pending_limits: Vec<PendingLimits>,
    pub pending_unrestrict_at: Option<u64>,
    pub pending_recipients: Vec<PendingRecipient>,
}
