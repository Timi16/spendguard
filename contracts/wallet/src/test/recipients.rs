//! The optional approved-recipients restriction.

use super::*;
use crate::{Error, MAX_RECIPIENTS};

fn restricted(env: &Env, recipients: std::vec::Vec<Address>) -> Ctx {
    setup_with(
        env,
        Setup {
            restrict: true,
            recipients,
            ..Setup::default()
        },
    )
}

#[test]
fn approved_recipient_is_paid_and_unapproved_is_rejected() {
    let env = new_env();
    let approved = Address::generate(&env);
    let ctx = restricted(&env, std::vec![approved.clone()]);
    let stranger = ctx.someone();

    ctx.wallet.transfer(&approved, &(30 * USDC));
    assert_eq!(ctx.balance(&approved), 30 * USDC);

    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &(30 * USDC)),
        Err(Ok(Error::RecipientNotApproved))
    );
    assert_eq!(ctx.balance(&stranger), 0);
    assert_eq!(ctx.wallet.get_state().spent_today, 30 * USDC);
}

/// Being approved does not exempt a recipient from the limits.
#[test]
fn approved_recipient_is_still_subject_to_limits() {
    let env = new_env();
    let approved = Address::generate(&env);
    let ctx = restricted(&env, std::vec![approved.clone()]);

    assert_eq!(
        ctx.wallet.try_transfer(&approved, &(75 * USDC)),
        Err(Ok(Error::ExceedsTxLimit))
    );
    for _ in 0..4 {
        ctx.wallet.transfer(&approved, &(50 * USDC));
    }
    assert_eq!(
        ctx.wallet.try_transfer(&approved, &USDC),
        Err(Ok(Error::ExceedsDailyLimit))
    );
}

/// With the restriction off, anyone can be paid, and the other rules still apply.
#[test]
fn restriction_off_allows_any_recipient_but_keeps_the_limits() {
    let ctx = setup();
    let stranger = ctx.someone();

    ctx.wallet.transfer(&stranger, &(30 * USDC));
    assert_eq!(ctx.balance(&stranger), 30 * USDC);

    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &(75 * USDC)),
        Err(Ok(Error::ExceedsTxLimit))
    );
    for _ in 0..3 {
        ctx.wallet.transfer(&stranger, &(50 * USDC));
    }
    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &(30 * USDC)),
        Err(Ok(Error::ExceedsDailyLimit))
    );
}

#[test]
fn restriction_with_no_recipients_blocks_every_payment() {
    let env = new_env();
    let ctx = restricted(&env, std::vec![]);
    assert_eq!(
        ctx.wallet.try_transfer(&ctx.someone(), &USDC),
        Err(Ok(Error::RecipientNotApproved))
    );
    assert_eq!(
        ctx.wallet.try_transfer(&ctx.owner, &USDC),
        Err(Ok(Error::RecipientNotApproved))
    );
}

#[test]
fn turning_the_restriction_on_takes_effect_immediately() {
    let ctx = setup();
    let stranger = ctx.someone();
    ctx.wallet.transfer(&stranger, &(10 * USDC));

    ctx.wallet.set_restriction(&true);
    assert!(ctx.wallet.get_state().restrict);
    assert_eq!(
        ctx.wallet.try_transfer(&stranger, &(10 * USDC)),
        Err(Ok(Error::RecipientNotApproved))
    );
}

#[test]
fn removed_recipient_is_rejected_immediately() {
    let env = new_env();
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let ctx = restricted(&env, std::vec![a.clone(), b.clone()]);

    ctx.wallet.remove_recipient(&a);
    assert!(!ctx.wallet.is_approved(&a));
    assert!(ctx.wallet.is_approved(&b));
    assert_eq!(
        ctx.wallet.get_state().recipients,
        to_vec(&env, core::slice::from_ref(&b))
    );
    assert_eq!(
        ctx.wallet.try_transfer(&a, &USDC),
        Err(Ok(Error::RecipientNotApproved))
    );
    ctx.wallet.transfer(&b, &USDC);
}

#[test]
fn recipient_list_errors() {
    let env = new_env();
    let approved = Address::generate(&env);
    let ctx = restricted(&env, std::vec![approved.clone()]);
    let waiting = ctx.someone();
    ctx.wallet.add_recipient(&waiting);

    // Already approved, or already waiting.
    assert_eq!(
        ctx.wallet.try_add_recipient(&approved),
        Err(Ok(Error::RecipientExists))
    );
    assert_eq!(
        ctx.wallet.try_add_recipient(&waiting),
        Err(Ok(Error::RecipientExists))
    );
    // Not there at all.
    assert_eq!(
        ctx.wallet.try_remove_recipient(&ctx.someone()),
        Err(Ok(Error::RecipientNotFound))
    );
    // The vault cannot approve itself.
    assert_eq!(
        ctx.wallet.try_add_recipient(&ctx.wallet.address),
        Err(Ok(Error::SelfTransfer))
    );
}

#[test]
fn recipient_list_cannot_grow_past_its_cap() {
    let env = new_env();
    let recipients = (0..MAX_RECIPIENTS - 1)
        .map(|_| Address::generate(&env))
        .collect();
    let ctx = restricted(&env, recipients);

    ctx.wallet.add_recipient(&ctx.someone()); // 19 approved + 1 waiting = 20
    assert_eq!(
        ctx.wallet.try_add_recipient(&ctx.someone()),
        Err(Ok(Error::RecipientListFull))
    );
    ctx.advance(DELAY);
    assert_eq!(ctx.wallet.get_state().recipients.len(), MAX_RECIPIENTS);
    assert_eq!(
        ctx.wallet.try_add_recipient(&ctx.someone()),
        Err(Ok(Error::RecipientListFull))
    );
}
