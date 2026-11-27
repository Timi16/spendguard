//! Each change emits an event with everything needed to rebuild the history.

use soroban_sdk::{testutils::Events as _, Event as _};

use super::*;
use crate::{
    LimitsSet, Payment, PendingCancelled, PendingKind, RecipientAdded, RecipientRemoved,
    RestrictSet,
};

fn vault_events(ctx: &Ctx) -> soroban_sdk::testutils::ContractEvents {
    ctx.env
        .events()
        .all()
        .filter_by_contract(&ctx.wallet.address)
}

#[test]
fn payment_event() {
    let ctx = setup();
    let to = ctx.someone();
    ctx.wallet.transfer(&to, &(30 * USDC));
    ctx.wallet.transfer(&to, &(20 * USDC));

    assert_eq!(
        vault_events(&ctx),
        [Payment {
            to: to.clone(),
            amount: 20 * USDC,
            day: 20_000,
            spent_today: 50 * USDC,
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );
}

#[test]
fn rejected_payment_emits_nothing() {
    let ctx = setup();
    let _ = ctx.wallet.try_transfer(&ctx.someone(), &(75 * USDC));
    assert_eq!(vault_events(&ctx).events().len(), 0);
}

#[test]
fn limits_events() {
    let ctx = setup();

    ctx.wallet.set_limits(&(20 * USDC), &(100 * USDC));
    assert_eq!(
        vault_events(&ctx),
        [LimitsSet {
            active_tx_limit: 20 * USDC,
            active_daily_limit: 100 * USDC,
            target_tx_limit: 20 * USDC,
            target_daily_limit: 100 * USDC,
            effective_at: T0,
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );

    ctx.wallet.set_limits(&(10 * USDC), &(500 * USDC));
    assert_eq!(
        vault_events(&ctx),
        [LimitsSet {
            active_tx_limit: 10 * USDC,
            active_daily_limit: 100 * USDC,
            target_tx_limit: 10 * USDC,
            target_daily_limit: 500 * USDC,
            effective_at: T0 + DELAY,
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );
}

#[test]
fn restriction_and_recipient_events() {
    let ctx = setup();
    let r = ctx.someone();

    ctx.wallet.set_restriction(&true);
    assert_eq!(
        vault_events(&ctx),
        [RestrictSet {
            enabled: true,
            effective_at: T0,
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );

    ctx.wallet.set_restriction(&false);
    assert_eq!(
        vault_events(&ctx),
        [RestrictSet {
            enabled: false,
            effective_at: T0 + DELAY,
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );

    ctx.wallet.add_recipient(&r);
    assert_eq!(
        vault_events(&ctx),
        [RecipientAdded {
            addr: r.clone(),
            effective_at: T0 + DELAY,
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );

    ctx.wallet
        .cancel_pending(&PendingKind::Recipient(r.clone()));
    assert_eq!(
        vault_events(&ctx),
        [PendingCancelled {
            kind: PendingKind::Recipient(r.clone()),
        }
        .to_xdr(&ctx.env, &ctx.wallet.address)]
    );

    ctx.wallet.add_recipient(&r);
    ctx.wallet.remove_recipient(&r);
    assert_eq!(
        vault_events(&ctx),
        [RecipientRemoved { addr: r.clone() }.to_xdr(&ctx.env, &ctx.wallet.address)]
    );
}
