// validation.ts — input validation for subscription form fields

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

/** Validates XLM amount input */
export function validateAmount(amount: string): ValidationResult {
  const num = parseFloat(amount);
  if (!amount || isNaN(num)) return { valid: false, error: "Amount is required" };
  if (num <= 0)              return { valid: false, error: "Amount must be greater than 0" };
  if (num > 1_000_000)       return { valid: false, error: "Amount exceeds maximum allowed" };
  // fix: minimum balance check — XLM base reserve is 1 XLM (closes #1)
  if (num < 1)               return { valid: false, error: "Minimum subscription amount is 1 XLM" };
  return { valid: true };
}

/** Validates billing interval in days */
export function validateInterval(days: string): ValidationResult {
  const num = parseInt(days, 10);
  if (!days || isNaN(num)) return { valid: false, error: "Interval is required" };
  if (num < 1)             return { valid: false, error: "Interval must be at least 1 day" };
  if (num > 365)           return { valid: false, error: "Interval cannot exceed 365 days" };
  return { valid: true };
}

/** Validates a Stellar public key (G...) */
export function validateAddress(address: string): ValidationResult {
  if (!address)                        return { valid: false, error: "Address is required" };
  if (!address.startsWith("G") && !address.startsWith("C")) return { valid: false, error: "Must be a valid Stellar G or C address" };
  if (address.length !== 56)           return { valid: false, error: "Invalid Stellar address length" };
  return { valid: true };
}

// ── Form Validation Helpers ───────────────────────────────────────────────────

export const DEFAULT_INTERVAL_SECONDS = 2592000; // 30 days

export interface FieldErrors {
  merchant?: string;
  merchantAddress?: string;
  token?: string;
  tokenAddress?: string;
  amount?: string;
  interval?: string;
}

export function validateSubscriptionForm(values: {
  merchantAddress?: string;
  merchant?: string;
  tokenAddress?: string;
  token?: string;
  amount: string;
  interval: string;
}): FieldErrors {
  const errors: FieldErrors = {};

  const merchantVal = (values.merchantAddress ?? values.merchant ?? '').trim();
  const merchantRes = validateAddress(merchantVal);
  if (!merchantRes.valid) {
    errors.merchant = merchantRes.error;
    errors.merchantAddress = merchantRes.error;
  }

  const tokenVal = (values.tokenAddress ?? values.token ?? '').trim();
  const tokenRes = validateAddress(tokenVal);
  if (!tokenRes.valid) {
    errors.token = tokenRes.error;
    errors.tokenAddress = tokenRes.error;
  }

  const amountRes = validateAmount(values.amount.trim());
  if (!amountRes.valid) errors.amount = amountRes.error;

  const intervalSec = parseInt(values.interval, 10);
  if (!values.interval || isNaN(intervalSec)) {
    errors.interval = 'Interval is required';
  } else if (intervalSec < 86400) {
    errors.interval = 'Interval must be at least 1 day (86,400s)';
  } else if (intervalSec > 31536000) {
    errors.interval = 'Interval cannot exceed 365 days (31,536,000s)';
  }

  return errors;
}

export function isFormValid(errors: FieldErrors): boolean {
  return Object.values(errors).every((err) => !err);
}
