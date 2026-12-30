import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { onAuthStateChanged, User } from 'firebase/auth';
import { RefreshCw, WifiOff } from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import { BRAND_LOGO_PATH } from './types/marketplace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DeliveryPartnerApp } from './components/DeliveryPartnerApp';
import './index.css';

function DeliveryStandaloneShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [checkingNetwork, setCheckingNetwork] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  const checkBackend = useCallback(async () => {
    setCheckingNetwork(true);
    setConnectionError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setConnectionError('No internet connection detected. Turn on mobile data or Wi-Fi and try again.');
      setCheckingNetwork(false);
      return;
    }

    setIsOnline(true);
    try {
      const ok = await testConnection();
      if (!ok) {
        setConnectionError(
          'Unable to reach the e MART backend server right now. Check your internet connection and retry.'
        );
      }
    } catch {
      setConnectionError(
        'Unable to connect to the e MART backend service. Please check your connection and retry.'
      );
    } finally {
      setCheckingNetwork(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthLoading(false);
      },
      () => {
        setAuthLoading(false);
        setConnectionError('Authentication service is currently unreachable. Please retry.');
      }
    );

    void checkBackend();

    const handleOnline = () => {
      setIsOnline(true);
      void checkBackend();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setConnectionError('You are offline. Reconnect to the internet to load your deliveries.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [checkBackend]);

  // Initial branded loading screen
  if (authLoading || (checkingNetwork && !user && !connectionError)) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] text-white flex flex-col items-center justify-center px-6 text-center gap-4">
        <img
          src={BRAND_LOGO_PATH}
          alt="e MART Delivery Partner"
          className="w-16 h-16 rounded-2xl object-cover shadow-lg bg-white/10"
        />
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold tracking-tight">
            e MART <span className="text-[#14B8A6]">Delivery Partner</span>
          </h1>
          <p className="text-xs text-white/70">Connecting securely to e MART backend...</p>
        </div>
        <div className="w-8 h-8 border-2 border-white/20 border-t-[#14B8A6] rounded-full animate-spin" />
      </div>
    );
  }

  // Dedicated connection error & retry screen (replaces raw WebView ERR_HTTP_RESPONSE_CODE_FAILURE)
  if ((!isOnline || connectionError) && !user) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] flex flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center">
            <WifiOff className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-[#0B1F3A]">
              Connection Unavailable
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {connectionError || 'Please check your internet connection and try again.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void checkBackend()}
            disabled={checkingNetwork}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white font-display font-semibold text-sm cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${checkingNetwork ? 'animate-spin' : ''}`} />
            {checkingNetwork ? 'Retrying...' : 'Retry Connection'}
          </button>
          <p className="text-[11px] text-slate-400">
            Package: com.emart.deliverypartner
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA]">
      {(!isOnline || connectionError) && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            {connectionError || 'You appear to be offline.'}
          </span>
          <button
            type="button"
            onClick={() => void checkBackend()}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      <DeliveryPartnerApp user={user} authLoading={authLoading} currencySymbol="₹" />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <DeliveryStandaloneShell />
  </ErrorBoundary>
);
