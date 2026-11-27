//! Contract tests. Each file covers one area of the specification.

extern crate std;

use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    Address, Env, Vec,
};

use crate::{SpendGuardWallet, SpendGuardWalletClient};

mod auth;
mod bypass;
mod daily;
mod delay;
mod events;
mod init;
mod limits;
mod props;
mod recipients;
mod vectors;

/// One whole token in base units (7 decimals, as USDC on Stellar).
pub const USDC: i128 = 10_000_000;
pub const DAY: u64 = 86_400;
/// 10:00:00 UTC on UTC day 20,000.
pub const T0: u64 = 20_000 * DAY + 10 * 3_600;
/// Delay used by the test vaults: one hour.
pub const DELAY: u64 = 3_600;

pub struct Ctx {
    pub env: Env,
    pub owner: Address,
    pub token: Address,
    pub usdc: TokenClient<'static>,
    pub wallet: SpendGuardWalletClient<'static>,
}

impl Ctx {
    pub fn set_time(&self, timestamp: u64) {
        self.env.ledger().set_timestamp(timestamp);
    }

    pub fn advance(&self, secs: u64) {
        self.set_time(self.env.ledger().timestamp() + secs);
    }

    pub fn someone(&self) -> Address {
        Address::generate(&self.env)
    }

    pub fn balance(&self, addr: &Address) -> i128 {
        self.usdc.balance(addr)
    }

    pub fn vault_balance(&self) -> i128 {
        self.usdc.balance(&self.wallet.address)
    }

    /// Stops mocking authorizations: from here on, nothing is authorized
    /// unless a test supplies it explicitly.
    pub fn enforce_auth(&self) {
        self.env.set_auths(&[]);
    }
}

pub struct Setup {
    pub tx_limit: i128,
    pub daily_limit: i128,
    pub restrict: bool,
    pub recipients: std::vec::Vec<Address>,
    pub delay_secs: u64,
    pub funding: i128,
}

impl Default for Setup {
    fn default() -> Self {
        Setup {
            tx_limit: 50 * USDC,
            daily_limit: 200 * USDC,
            restrict: false,
            recipients: std::vec![],
            delay_secs: DELAY,
            funding: 1_000 * USDC,
        }
    }
}

pub fn new_env() -> Env {
    let env = Env::default();
    env.ledger().set_timestamp(T0);
    env.mock_all_auths();
    env
}

pub fn to_vec(env: &Env, addrs: &[Address]) -> Vec<Address> {
    let mut v = Vec::new(env);
    for a in addrs {
        v.push_back(a.clone());
    }
    v
}

/// A vault with a per-payment limit of 50, a daily limit of 200, no recipient
/// restriction, a one-hour delay and 1,000 tokens, at 10:00 UTC.
pub fn setup() -> Ctx {
    setup_with(&new_env(), Setup::default())
}

pub fn setup_with(env: &Env, s: Setup) -> Ctx {
    let admin = Address::generate(env);
    let token = env.register_stellar_asset_contract_v2(admin).address();
    let owner = Address::generate(env);
    let wallet_id = env.register(
        SpendGuardWallet,
        (
            owner.clone(),
            token.clone(),
            s.tx_limit,
            s.daily_limit,
            s.restrict,
            to_vec(env, &s.recipients),
            s.delay_secs,
        ),
    );
    if s.funding > 0 {
        StellarAssetClient::new(env, &token).mint(&wallet_id, &s.funding);
    }
    Ctx {
        env: env.clone(),
        owner,
        usdc: TokenClient::new(env, &token),
        token,
        wallet: SpendGuardWalletClient::new(env, &wallet_id),
    }
}

/// A token that reports a large balance and always fails to transfer. Used to
/// prove that a failure after the spending record is written undoes the record.
#[contract]
pub struct TrapToken;

#[contractimpl]
impl TrapToken {
    pub fn balance(_env: Env, _id: Address) -> i128 {
        1_000_000 * USDC
    }

    pub fn transfer(_env: Env, _from: Address, _to: Address, _amount: i128) {
        panic!("token transfer failed");
    }
}
