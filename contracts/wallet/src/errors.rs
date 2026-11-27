use soroban_sdk::contracterror;

/// Stable error codes. The web app maps each code to an explanation, so the
/// numbers must never be reused or reordered.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Amount is zero or negative.
    InvalidAmount = 1,
    /// Amount is above the per-payment limit.
    ExceedsTxLimit = 2,
    /// Amount would take today's spending above the daily limit.
    ExceedsDailyLimit = 3,
    /// Approved-recipients mode is on and the recipient is not approved.
    RecipientNotApproved = 4,
    /// The vault does not hold enough of the token.
    InsufficientBalance = 5,
    /// The recipient is the vault itself.
    SelfTransfer = 6,
    /// A limit is zero or negative, or the per-payment limit is above the daily limit.
    InvalidLimits = 7,
    /// The recipient is already approved or already waiting to be approved.
    RecipientExists = 8,
    /// The recipient is neither approved nor waiting.
    RecipientNotFound = 9,
    /// The approved list (including waiting entries) is full.
    RecipientListFull = 10,
    /// Arithmetic overflow.
    Overflow = 11,
    /// Too many recipients are waiting out the delay.
    PendingListFull = 12,
    /// There is no pending change of that kind to cancel.
    NothingPending = 13,
    /// The delay is outside the allowed range.
    InvalidDelay = 14,
}
