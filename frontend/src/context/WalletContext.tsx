'use client';

/**
 * WalletContext.tsx
 *
 * React context for Freighter wallet state with desktop extension & mobile deep-link support.
 * Requirements: 9.1–9.6 + Issue #3 Acceptance Criteria
 */

import React, {
  createContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  connectWallet,
  detectFreighter,
  isMobileBrowser,
  getMobileOS,
  launchFreighterDeepLink,
  type ConnectionMethod,
  type MobileOS,
  FREIGHTER_STORE_URLS,
} from '@/lib/wallet_manager';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WalletContextValue {
  /** Connected account public key, or null when disconnected. */
  publicKey: string | null;
  /** True while a connect request is in flight. */
  isConnecting: boolean;
  /** Error message from the last failed connect attempt. */
  connectError: string | null;
  /** True when Freighter extension or in-app provider is detected. */
  freighterInstalled: boolean;
  /** True when the user is visiting on a mobile device / browser. */
  isMobile: boolean;
  /** Detected mobile operating system ('ios' | 'android' | 'other' | null). */
  mobileOS: MobileOS;
  /** Active wallet connection method ('extension' | 'deep-link' | 'wallet-connect' | null). */
  connectionMethod: ConnectionMethod | null;
  /** Trigger wallet connection. */
  connect: (method?: ConnectionMethod) => Promise<void>;
  /** Direct deep-link launcher for mobile devices. */
  openFreighterDeepLink: () => void;
  /** Store URL for downloading Freighter on the user's specific platform. */
  downloadUrl: string;
  /** Clear publicKey and return to disconnected state. */
  disconnect: () => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

export const WalletContext = createContext<WalletContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function WalletProvider({ children }: { children: ReactNode }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [freighterInstalled, setFreighterInstalled] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileOS, setMobileOS] = useState<MobileOS>(null);
  const [connectionMethod, setConnectionMethod] = useState<ConnectionMethod | null>(null);

  useEffect(() => {
    const mobile = isMobileBrowser();
    const os = getMobileOS();
    setIsMobile(mobile);
    setMobileOS(os);

    detectFreighter().then((installed) => {
      setFreighterInstalled(installed);
    });
  }, []);

  const downloadUrl =
    mobileOS === 'ios'
      ? FREIGHTER_STORE_URLS.ios
      : mobileOS === 'android'
      ? FREIGHTER_STORE_URLS.android
      : FREIGHTER_STORE_URLS.website;

  const openFreighterDeepLink = useCallback(() => {
    launchFreighterDeepLink();
  }, []);

  const connect = useCallback(async (preferredMethod?: ConnectionMethod) => {
    setIsConnecting(true);
    setConnectError(null);

    try {
      const installed = await detectFreighter();
      setFreighterInstalled(installed);

      const targetMethod = preferredMethod || (isMobile ? 'deep-link' : 'extension');
      const result = await connectWallet(targetMethod);

      setPublicKey(result.publicKey);
      setConnectionMethod(result.connectionMethod);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Wallet connection failed.';
      setConnectError(msg);
      setPublicKey(null);
      setConnectionMethod(null);
    } finally {
      setIsConnecting(false);
    }
  }, [isMobile]);

  const disconnect = useCallback(() => {
    setPublicKey(null);
    setConnectionMethod(null);
    setConnectError(null);
  }, []);

  return (
    <WalletContext.Provider
      value={{
        publicKey,
        isConnecting,
        connectError,
        freighterInstalled,
        isMobile,
        mobileOS,
        connectionMethod,
        connect,
        openFreighterDeepLink,
        downloadUrl,
        disconnect,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}
