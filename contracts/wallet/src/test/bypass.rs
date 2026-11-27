//! There is no way to move the vault's funds except through `transfer`.
//!
//! The vault is an ordinary contract, not an account contract: it has no
//! `__check_auth`. The token therefore accepts the vault's authorization only
//! when the vault itself makes the call, and the only place the vault calls
//! the token to move funds is inside `transfer`, after every rule has passed.

use soroban_sdk::{
    testutils::{MockAuth, MockAuthInvoke},
    IntoVal,
};

use super::*;

/// The owner cannot go around the vault by calling the token directly, even
/// with a valid owner signature on that call.
#[test]
fn owner_cannot_move_vault_funds_by_calling_the_token_directly() {
    let ctx = setup();
    let vault = ctx.wallet.address.clone();
    let amount = 500 * USDC; // far above every limit
    ctx.env.mock_auths(&[MockAuth {
        address: &ctx.owner,
        invoke: &MockAuthInvoke {
            contract: &ctx.token,
            fn_name: "transfer",
            args: (vault.clone(), ctx.owner.clone(), amount).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);

    assert!(ctx.usdc.try_transfer(&vault, &ctx.owner, &amount).is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
    assert_eq!(ctx.balance(&ctx.owner), 0);
}

#[test]
fn a_stranger_cannot_move_vault_funds_by_calling_the_token_directly() {
    let ctx = setup();
    let vault = ctx.wallet.address.clone();
    let attacker = ctx.someone();
    ctx.env.mock_auths(&[MockAuth {
        address: &attacker,
        invoke: &MockAuthInvoke {
            contract: &ctx.token,
            fn_name: "transfer",
            args: (vault.clone(), attacker.clone(), 10 * USDC).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);

    assert!(ctx
        .usdc
        .try_transfer(&vault, &attacker, &(10 * USDC))
        .is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
}

/// Nobody can give themselves an allowance over the vault's funds, so the
/// token's `transfer_from` and `burn_from` have nothing to draw on.
#[test]
fn nobody_can_obtain_an_allowance_over_the_vault() {
    let ctx = setup();
    let vault = ctx.wallet.address.clone();
    let attacker = ctx.someone();
    let live_until = ctx.env.ledger().sequence() + 1_000;

    for signer in [&ctx.owner, &attacker] {
        ctx.env.mock_auths(&[MockAuth {
            address: signer,
            invoke: &MockAuthInvoke {
                contract: &ctx.token,
                fn_name: "approve",
                args: (vault.clone(), attacker.clone(), 500 * USDC, live_until).into_val(&ctx.env),
                sub_invokes: &[],
            },
        }]);
        assert!(ctx
            .usdc
            .try_approve(&vault, &attacker, &(500 * USDC), &live_until)
            .is_err());
    }
    assert_eq!(ctx.usdc.allowance(&vault, &attacker), 0);

    // With no allowance, pulling funds fails even when the attacker signs.
    ctx.env.mock_auths(&[MockAuth {
        address: &attacker,
        invoke: &MockAuthInvoke {
            contract: &ctx.token,
            fn_name: "transfer_from",
            args: (attacker.clone(), vault.clone(), attacker.clone(), 10 * USDC).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);
    assert!(ctx
        .usdc
        .try_transfer_from(&attacker, &vault, &attacker, &(10 * USDC))
        .is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
}

#[test]
fn nobody_can_burn_the_vaults_funds() {
    let ctx = setup();
    let vault = ctx.wallet.address.clone();
    ctx.env.mock_auths(&[MockAuth {
        address: &ctx.owner,
        invoke: &MockAuthInvoke {
            contract: &ctx.token,
            fn_name: "burn",
            args: (vault.clone(), 10 * USDC).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);
    assert!(ctx.usdc.try_burn(&vault, &(10 * USDC)).is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
}

/// Deposits need nothing from the vault and are not spending.
#[test]
fn anyone_can_deposit_and_deposits_are_not_spending() {
    let ctx = setup();
    let depositor = ctx.someone();
    soroban_sdk::token::StellarAssetClient::new(&ctx.env, &ctx.token)
        .mint(&depositor, &(100 * USDC));

    ctx.usdc
        .transfer(&depositor, &ctx.wallet.address, &(100 * USDC));
    let s = ctx.wallet.get_state();
    assert_eq!(s.balance, 1_100 * USDC);
    assert_eq!(s.spent_today, 0);
}
