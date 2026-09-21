/**
 * wallet_manager.ts
 *
 * Freighter wallet integration layer.
 * All @stellar/freighter-api calls and mobile deep-link handling are isolated here.
 *
 * Requirements: 9.1, 9.2, 9.3, 9.4 + Issue #3 Mobile Deep-link & WalletConnect support
 */

import {
  isConnected,
  isAllowed,
  setAllowed,
  requestAccess,
  getAddress,
  signTransaction,
} from '@stellar/freighter-api';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ConnectionMethod = 'extension' | 'deep-link' | 'wallet-connect';

export type MobileOS = 'ios' | 'android' | 'other' | null;

export const FREIGHTER_STORE_URLS = {
  ios: 'https://apps.apple.com/app/freighter-stellar-wallet/id6477930691',
  android: 'https://play.google.com/store/apps/details?id=app.freighter',
  website: 'https://www.freighter.app',
};

// ─── Mobile Detection ─────────────────────────────────────────────────────────

/**
 * Returns true if running on a mobile browser (iOS / Android / mobile user agents).
 */
export function isMobileBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || navigator.vendor || (window as any).opera || '';
  const isMobileUA = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua);
  const isTouchScreen = 'ontouchstart' in window || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
  return isMobileUA || (Boolean(isTouchScreen) && window.innerWidth <= 768);
}

/**
 * Identifies the mobile operating system (iOS or Android).
 */
export function getMobileOS(): MobileOS {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return null;
  }
  const ua = navigator.userAgent || navigator.vendor || '';
  if (/iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream) {
    return 'ios';
  }
  if (/android/i.test(ua)) {
    return 'android';
  }
  if (isMobileBrowser()) {
    return 'other';
  }
  return null;
}

// ─── Freighter Deep-Links ─────────────────────────────────────────────────────

/**
 * Returns the universal link for opening this dApp inside the Freighter mobile browser.
 */
export function getFreighterDeepLink(targetUrl?: string): string {
  const currentUrl =
    targetUrl ||
    (typeof window !== 'undefined' ? window.location.href : 'https://drips.stellar.org');
  return `https://freighter.app/open?url=${encodeURIComponent(currentUrl)}`;
}

/**
 * Returns the native custom scheme for Freighter app.
 */
export function getFreighterNativeScheme(targetUrl?: string): string {
  const currentUrl =
    targetUrl ||
    (typeof window !== 'undefined' ? window.location.href : 'https://drips.stellar.org');
  return `freighter://browse?url=${encodeURIComponent(currentUrl)}`;
}

/**
 * Launches the Freighter app via deep-link.
 */
export function launchFreighterDeepLink(targetUrl?: string): void {
  if (typeof window === 'undefined') return;
  const link = getFreighterDeepLink(targetUrl);
  window.location.href = link;
}

// ─── Freighter Detection ──────────────────────────────────────────────────────

/**
 * Returns true if the Freighter extension or in-app browser provider is available.
 */
export async function detectFreighter(): Promise<boolean> {
  try {
    const result = await isConnected();
    return result.isConnected === true;
  } catch {
    return false;
  }
}

// ─── Wallet Connection ────────────────────────────────────────────────────────

export interface ConnectResult {
  publicKey: string;
  connectionMethod: ConnectionMethod;
}

/**
 * Request wallet access and return the connected Stellar public key (G-address).
 *
 * Supports:
 * 1. Desktop Freighter browser extension.
 * 2. In-app Freighter mobile browser (where freighter-api is injected).
 * 3. Mobile deep-linking to Freighter app.
 */
export async function connectWallet(
  preferredMethod?: ConnectionMethod,
): Promise<ConnectResult> {
  const isMobile = isMobileBrowser();
  const installed = await detectFreighter();

  // If on mobile without injected extension and user requested deep link
  if (isMobile && !installed && preferredMethod === 'deep-link') {
    launchFreighterDeepLink();
    throw new Error(
      'Opening Freighter mobile app... If the app does not open automatically, install it from your device app store.',
    );
  }

  // If on mobile without injected extension and user didn't specify deep-link
  if (isMobile && !installed) {
    const os = getMobileOS();
    const storeLink = os === 'ios' ? FREIGHTER_STORE_URLS.ios : FREIGHTER_STORE_URLS.android;
    throw new Error(
      `Freighter mobile is required. Open in Freighter app or install it from: ${storeLink}`,
    );
  }

  // Desktop without extension
  if (!installed) {
    throw new Error(
      'Freighter wallet is not installed. ' +
        'Install it from https://www.freighter.app to continue.',
    );
  }

  // Grant site allowance if not already granted
  const allowed = await isAllowed();
  if (!allowed.isAllowed) {
    await setAllowed();
  }

  // Request explicit account access for this session
  const access = await requestAccess();
  if (access.error) {
    throw new Error(`Access was denied: ${access.error}`);
  }

  let pubKey = (access as any).address || (access as any).publicKey;
  if (!pubKey) {
    const keyResult = await getAddress();
    if (keyResult.error) {
      throw new Error(`Could not retrieve public key: ${keyResult.error}`);
    }
    pubKey = keyResult.address;
  }

  if (!pubKey) {
    throw new Error('Freighter returned an empty public key.');
  }

  const method: ConnectionMethod = isMobile ? 'deep-link' : 'extension';
  return {
    publicKey: pubKey,
    connectionMethod: method,
  };
}

// ─── Transaction Signing ──────────────────────────────────────────────────────

/**
 * Sign a Stellar transaction XDR using the connected Freighter account.
 */
export async function signTx(
  xdr: string,
  networkPassphrase: string,
): Promise<string> {
  const result = await signTransaction(xdr, { networkPassphrase });

  if ('error' in result && result.error) {
    throw new Error(`Transaction signing failed: ${result.error}`);
  }

  const signed = (result as { signedTxXdr: string }).signedTxXdr;
  if (!signed) {
    throw new Error('Freighter returned an empty signed transaction XDR.');
  }

  return signed;
}
