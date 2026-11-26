import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BurgerSplashIntro } from '../components/burger-splash-intro';
import { useBurgerHomeFonts } from '../components/use-fonts';
import { getApiClient } from '../lib/api';
import { configureBranchPreferenceStore, restorePreferredBranchId } from '../lib/branch-preference';
import { configureDiningStore, restoreDiningContext } from '../lib/dining-context';
import { durableKv, secureKv } from '../lib/native-kv';
import { registerPushToken } from '../lib/push-token';
import { authSessionResponseSchema } from '../lib/schemas';
import {
  configureSessionStores,
  getAuthBootstrapState,
  restoreSession,
  setSessionRefresh,
} from '../lib/session';
import { FavoritesProvider } from '../lib/use-favorites';
import { colors } from '../theme';

export default function RootLayout() {
  const fontsReady = useBurgerHomeFonts();
  const [sessionReady, setSessionReady] = useState(false);
  const [splashFinished, setSplashFinished] = useState(false);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.canvas);
  }, []);

  useEffect(() => {
    configureSessionStores({ secret: secureKv, guest: durableKv });
    configureDiningStore(durableKv);
    configureBranchPreferenceStore(durableKv);
    void restoreDiningContext();
    void restorePreferredBranchId();
    setSessionRefresh(async (refreshToken) => {
      const res = await getApiClient().request({
        method: 'POST',
        path: '/auth/customer/refresh',
        body: { refreshToken },
        schema: authSessionResponseSchema,
      });
      return {
        customerId: res.data.customerId,
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
        refreshExpiresAt: res.data.refreshExpiresAt,
      };
    });
    void restoreSession().finally(() => {
      setSessionReady(true);
      void registerPushToken();
    });
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && getAuthBootstrapState() === 'offline') {
        void restoreSession();
      }
    });
    return () => sub.remove();
  }, []);

  const isReady = Boolean(fontsReady && sessionReady);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <FavoritesProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.canvas },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="assistant" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="search" />
          <Stack.Screen name="cart" />
          <Stack.Screen name="checkout" />
          <Stack.Screen name="payment/[checkoutId]" />
          <Stack.Screen name="payment/return" options={{ animation: 'none' }} />
          <Stack.Screen name="orders/[orderId]/index" />
          <Stack.Screen name="orders/[orderId]/confirmation" />
          <Stack.Screen name="auth" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="auth/callback" />
          <Stack.Screen name="auth/reset" />
          <Stack.Screen name="account/addresses" />
          <Stack.Screen name="account/settings" />
          <Stack.Screen name="account/security" />
          <Stack.Screen name="account/favorites" />
          <Stack.Screen name="account/club" />
          <Stack.Screen name="account/spin" />
          <Stack.Screen name="account/notifications" />
          <Stack.Screen name="account/support" />
          <Stack.Screen name="products/[id]" />
          <Stack.Screen name="table/index" />
          <Stack.Screen name="table/scan" />
          <Stack.Screen name="table/[code]" />
          <Stack.Screen name="address" />
          <Stack.Screen name="branches" />
          <Stack.Screen name="legal/index" />
          <Stack.Screen name="legal/allergens" />
        </Stack>
      </FavoritesProvider>

      {!splashFinished ? (
        <BurgerSplashIntro
          isReady={isReady}
          onFinish={() => setSplashFinished(true)}
        />
      ) : null}
    </SafeAreaProvider>
  );
}
