// validation.ts — input validation for subscription form fields

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export const DEFAULT_INTERVAL_SECONDS = 2592000; // 30 days in seconds

export interface FieldErrors {
  merchantAddress?: string;
  tokenAddress?: string;
  amount?: string;
  interval?: string;
}

export interface SubscriptionFormData {
  merchantAddress: string;
  tokenAddress: string;
  amount: string;
  interval: string;
}

/** Validates XLM / token amount input */
export function validateAmount(amount: string): ValidationResult {
  const num = parseFloat(amount);
  if (!amount || isNaN(num)) return { valid: false, error: "Amount is required" };
  if (num <= 0)              return { valid: false, error: "Amount must be greater than 0" };
  if (num > 1_000_000)       return { valid: false, error: "Amount exceeds maximum allowed" };
  if (num < 1)               return { valid: false, error: "Minimum subscription amount is 1" };
  return { valid: true };
}

/** Validates billing interval in days or seconds */
export function validateInterval(intervalStr: string): ValidationResult {
  const num = parseInt(intervalStr, 10);
  if (!intervalStr || isNaN(num)) return { valid: false, error: "Interval is required" };
  if (num < 86400) return { valid: false, error: "Interval must be at least 1 day (86400 seconds)" };
  if (num > 31536000) return { valid: false, error: "Interval cannot exceed 365 days (31536000 seconds)" };
  return { valid: true };
}

/** Validates a Stellar public key (G...) */
export function validateAddress(address: string): ValidationResult {
  const trimmed = address.trim();
  if (!trimmed) return { valid: false, error: "Address is required" };
  if (!trimmed.startsWith("G")) return { valid: false, error: "Must be a valid Stellar public key (starts with G)" };
  if (trimmed.length !== 56) return { valid: false, error: "Stellar address must be 56 characters" };
  return { valid: true };
}

/** Validates a Stellar contract / token address (C...) */
export function validateContractAddress(address: string): ValidationResult {
  const trimmed = address.trim();
  if (!trimmed) return { valid: false, error: "Token address is required" };
  if (!trimmed.startsWith("C") && !trimmed.startsWith("G")) {
    return { valid: false, error: "Must be a valid Soroban contract address (starts with C or G)" };
  }
  if (trimmed.length !== 56) return { valid: false, error: "Contract address must be 56 characters" };
  return { valid: true };
}

/** Validates the entire subscription form and returns field-level error messages */
export function validateSubscriptionForm(data: SubscriptionFormData): FieldErrors {
  const errors: FieldErrors = {};

  const merchantRes = validateAddress(data.merchantAddress);
  if (!merchantRes.valid) {
    errors.merchantAddress = merchantRes.error;
  }

  const tokenRes = validateContractAddress(data.tokenAddress);
  if (!tokenRes.valid) {
    errors.tokenAddress = tokenRes.error;
  }

  const amountRes = validateAmount(data.amount);
  if (!amountRes.valid) {
    errors.amount = amountRes.error;
  }

  const intervalRes = validateInterval(data.interval);
  if (!intervalRes.valid) {
    errors.interval = intervalRes.error;
  }

  return errors;
}

/** Returns true if there are no validation errors */
export function isFormValid(errors: FieldErrors): boolean {
  return !errors.merchantAddress && !errors.tokenAddress && !errors.amount && !errors.interval;
}
