//! SpendGuard factory: creates one vault per owner and remembers where it is.
//!
//! The factory exists for three reasons:
//!
//! * The app can find a user's vault from their address alone, with no server.
//! * The token is fixed here, so a vault created through the factory always
//!   holds the real USDC and never a look-alike.
//! * A vault's address follows from its owner's address, so it is predictable.
//!
//! The factory never holds funds and has no power over the vaults it creates.
#![no_std]
// `create_wallet` takes the vault's whole initial policy, which is more
// arguments than clippy allows by default.
#![allow(clippy::too_many_arguments)]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, xdr::ToXdr, Address,
    BytesN, ContractExecutable, Env, Vec,
};

#[cfg(test)]
mod test;

/// About one day of ledgers at 5 seconds each.
const DAY_IN_LEDGERS: u32 = 17_280;
const INSTANCE_TTL: u32 = 30 * DAY_IN_LEDGERS;
const REGISTRY_TTL: u32 = 120 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum FactoryError {
    /// This owner already has a vault.
    WalletExists = 1,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Token,
    WalletWasm,
    Wallet(Address),
}

/// A vault was created for `owner`.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WalletCreated {
    #[topic]
    pub owner: Address,
    pub wallet: Address,
}

#[contract]
pub struct SpendGuardFactory;

#[contractimpl]
impl SpendGuardFactory {
    /// `token` is the asset every vault will hold. `wallet_wasm_hash` is the
    /// hash of the uploaded vault code. Neither can be changed afterwards.
    pub fn __constructor(env: Env, token: Address, wallet_wasm_hash: BytesN<32>) {
        let s = env.storage().instance();
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::WalletWasm, &wallet_wasm_hash);
    }

    /// Creates the owner's vault with its first rules and returns its address.
    ///
    /// The owner must authorize the call. Without that, anyone could create
    /// "your" vault first, with rules of their choosing.
    ///
    /// The vault's constructor validates the rules; if it rejects them, the
    /// whole transaction fails and no vault exists.
    pub fn create_wallet(
        env: Env,
        owner: Address,
        tx_limit: i128,
        daily_limit: i128,
        restrict: bool,
        recipients: Vec<Address>,
        delay_secs: u64,
    ) -> Result<Address, FactoryError> {
        owner.require_auth();

        let key = DataKey::Wallet(owner.clone());
        if env.storage().persistent().has(&key) {
            return Err(FactoryError::WalletExists);
        }

        let instance = env.storage().instance();
        let token: Address = instance.get(&DataKey::Token).unwrap();
        let wasm_hash: BytesN<32> = instance.get(&DataKey::WalletWasm).unwrap();

        // The salt comes from the owner alone, so each owner has exactly one
        // possible vault address under this factory.
        let salt: BytesN<32> = env.crypto().sha256(&owner.clone().to_xdr(&env)).to_bytes();
        let wallet = env.deployer().with_current_contract(salt).deploy_contract(
            ContractExecutable::Wasm(wasm_hash),
            (
                owner.clone(),
                token,
                tx_limit,
                daily_limit,
                restrict,
                recipients,
                delay_secs,
            ),
        );

        env.storage().persistent().set(&key, &wallet);
        let registry_ttl = REGISTRY_TTL.min(env.storage().max_ttl());
        env.storage()
            .persistent()
            .extend_ttl(&key, registry_ttl, registry_ttl);
        Self::bump_instance(&env);

        WalletCreated {
            owner,
            wallet: wallet.clone(),
        }
        .publish(&env);
        Ok(wallet)
    }

    /// The owner's vault, if they have created one.
    pub fn wallet_of(env: Env, owner: Address) -> Option<Address> {
        env.storage().persistent().get(&DataKey::Wallet(owner))
    }

    /// The token every vault from this factory holds.
    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }

    /// Hash of the vault code this factory deploys.
    pub fn wallet_wasm_hash(env: Env) -> BytesN<32> {
        env.storage().instance().get(&DataKey::WalletWasm).unwrap()
    }
}

impl SpendGuardFactory {
    fn bump_instance(env: &Env) {
        let ttl = INSTANCE_TTL.min(env.storage().max_ttl());
        env.storage()
            .instance()
            .extend_ttl(ttl.saturating_sub(DAY_IN_LEDGERS), ttl);
    }
}
