//! Authorization: only the owner can pay or change the rules.

use soroban_sdk::{
    testutils::{AuthorizedFunction, AuthorizedInvocation, MockAuth, MockAuthInvoke},
    IntoVal, Symbol,
};

use super::*;
use crate::PendingKind;

#[test]
fn transfer_without_owner_authorization_fails() {
    let ctx = setup();
    let to = ctx.someone();
    ctx.enforce_auth();

    assert!(ctx.wallet.try_transfer(&to, &(10 * USDC)).is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
    assert_eq!(ctx.balance(&to), 0);
    assert_eq!(ctx.wallet.get_state().spent_today, 0);
}

/// Someone else signing the exact same call does not help: the vault asks for
/// the owner's authorization specifically.
#[test]
fn transfer_authorized_by_someone_else_fails() {
    let ctx = setup();
    let attacker = ctx.someone();
    let amount = 10 * USDC;
    ctx.env.mock_auths(&[MockAuth {
        address: &attacker,
        invoke: &MockAuthInvoke {
            contract: &ctx.wallet.address,
            fn_name: "transfer",
            args: (attacker.clone(), amount).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);

    assert!(ctx.wallet.try_transfer(&attacker, &amount).is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
    assert_eq!(ctx.balance(&attacker), 0);
    assert_eq!(ctx.wallet.get_state().spent_today, 0);
}

/// An owner authorization for one payment cannot be reused for a different one.
#[test]
fn owner_authorization_is_bound_to_the_exact_payment() {
    let ctx = setup();
    let friend = ctx.someone();
    let attacker = ctx.someone();
    ctx.env.mock_auths(&[MockAuth {
        address: &ctx.owner,
        invoke: &MockAuthInvoke {
            contract: &ctx.wallet.address,
            fn_name: "transfer",
            args: (friend.clone(), 10 * USDC).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);

    assert!(ctx.wallet.try_transfer(&attacker, &(10 * USDC)).is_err());
    assert!(ctx.wallet.try_transfer(&friend, &(50 * USDC)).is_err());
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);

    // The payment the owner did authorize goes through.
    ctx.wallet.transfer(&friend, &(10 * USDC));
    assert_eq!(ctx.balance(&friend), 10 * USDC);
}

#[test]
fn transfer_requires_exactly_the_owner_for_exactly_this_call() {
    let ctx = setup();
    let to = ctx.someone();
    ctx.wallet.transfer(&to, &(30 * USDC));

    assert_eq!(
        ctx.env.auths(),
        std::vec![(
            ctx.owner.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    ctx.wallet.address.clone(),
                    Symbol::new(&ctx.env, "transfer"),
                    (to.clone(), 30 * USDC).into_val(&ctx.env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );
}

#[test]
fn policy_changes_without_owner_authorization_fail() {
    let env = new_env();
    let approved = Address::generate(&env);
    let ctx = setup_with(
        &env,
        Setup {
            recipients: std::vec![approved.clone()],
            ..Setup::default()
        },
    );
    // Something to cancel, set up while the owner is still authorizing.
    ctx.wallet.set_limits(&(100 * USDC), &(500 * USDC));
    let before = ctx.wallet.get_state();
    let attacker = ctx.someone();
    ctx.enforce_auth();

    assert!(ctx
        .wallet
        .try_set_limits(&(1_000 * USDC), &(1_000 * USDC))
        .is_err());
    assert!(ctx.wallet.try_set_limits(&USDC, &USDC).is_err());
    assert!(ctx.wallet.try_set_restriction(&true).is_err());
    assert!(ctx.wallet.try_set_restriction(&false).is_err());
    assert!(ctx.wallet.try_add_recipient(&attacker).is_err());
    assert!(ctx.wallet.try_remove_recipient(&approved).is_err());
    assert!(ctx.wallet.try_cancel_pending(&PendingKind::Limits).is_err());

    assert_eq!(ctx.wallet.get_state(), before);
}

#[test]
fn policy_change_authorized_by_someone_else_fails() {
    let ctx = setup();
    let attacker = ctx.someone();
    let before = ctx.wallet.get_state();
    ctx.env.mock_auths(&[MockAuth {
        address: &attacker,
        invoke: &MockAuthInvoke {
            contract: &ctx.wallet.address,
            fn_name: "set_limits",
            args: (1_000 * USDC, 1_000 * USDC).into_val(&ctx.env),
            sub_invokes: &[],
        },
    }]);

    assert!(ctx
        .wallet
        .try_set_limits(&(1_000 * USDC), &(1_000 * USDC))
        .is_err());
    assert_eq!(ctx.wallet.get_state(), before);
}

/// Reading the vault and extending its lifetime need no authorization.
#[test]
fn views_and_bump_need_no_authorization() {
    let ctx = setup();
    ctx.enforce_auth();

    assert_eq!(ctx.wallet.get_state().tx_limit, 50 * USDC);
    assert_eq!(ctx.wallet.remaining_today(), 200 * USDC);
    assert!(!ctx.wallet.is_approved(&ctx.owner));
    ctx.wallet.bump();
    assert_eq!(ctx.vault_balance(), 1_000 * USDC);
}
