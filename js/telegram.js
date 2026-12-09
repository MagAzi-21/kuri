/**
 * Kuri Creatives & Events — Telegram WebApp SDK Wrapper
 * Strict per-account initDataUnsafe.user reader with desktop preview fallback.
 */

(() => {
const GUEST_USER = Object.freeze({
  id: 999999999,
  first_name: 'Guest',
  last_name: 'Builder',
  username: 'guest_builder',
  photo_url: '',
  isFallback: true,
});

function getWebApp() {
  return window.Telegram?.WebApp ?? null;
}

function getInitData() {
  return getWebApp()?.initData || '';
}

function getTelegramColorScheme() {
  const scheme = getWebApp()?.colorScheme;
  return scheme === 'light' || scheme === 'dark' ? scheme : null;
}

function setTelegramThemeColors(theme) {
  const tg = getWebApp();
  if (!tg) return;
  const headerColor = theme === 'light' ? '#ffffff' : '#000000';
  const bgColor = theme === 'light' ? '#fafafa' : '#000000';
  try {
    if (typeof tg.setHeaderColor === 'function') {
      tg.setHeaderColor(headerColor);
    }
    if (typeof tg.setBackgroundColor === 'function') {
      tg.setBackgroundColor(bgColor);
    }
  } catch (err) {
    console.warn('[TMA] Unable to update Telegram theme colors:', err);
  }
}

function initTelegram() {
  const tg = getWebApp();
  const rawUser = tg?.initDataUnsafe?.user;
  const isTelegramEnv = Boolean(tg && tg.initData && tg.initData.length > 0);

  if (tg) {
    try {
      tg.ready();
      tg.expand();
      setTelegramThemeColors(getTelegramColorScheme() || 'dark');
    } catch (err) {
      console.warn('[TMA] Telegram SDK fallback mode active:', err);
    }
  }

  const user =
    rawUser && rawUser.id
      ? {
          id: rawUser.id,
          first_name: rawUser.first_name || 'Builder',
          last_name: rawUser.last_name || '',
          username: rawUser.username || '',
          photo_url: rawUser.photo_url || '',
          isFallback: false,
        }
      : { ...GUEST_USER };

  return { tg, user, initData: getInitData(), isTelegramEnv };
}

function hapticImpact(style = 'light') {
  const hf = getWebApp()?.HapticFeedback;
  if (hf && typeof hf.impactOccurred === 'function') {
    try {
      hf.impactOccurred(style);
    } catch {
      // Ignore on unsupported clients
    }
  }
}

function hapticNotification(type = 'success') {
  const hf = getWebApp()?.HapticFeedback;
  if (hf && typeof hf.notificationOccurred === 'function') {
    try {
      hf.notificationOccurred(type);
    } catch {
      // Ignore on unsupported clients
    }
  }
}

let activeBackHandler = null;

function showBackButton(onClick) {
  const btn = getWebApp()?.BackButton;
  if (!btn) return;

  if (activeBackHandler && typeof btn.offClick === 'function') {
    btn.offClick(activeBackHandler);
  }
  activeBackHandler = onClick;
  btn.onClick(activeBackHandler);
  btn.show();
}

function hideBackButton() {
  const btn = getWebApp()?.BackButton;
  if (!btn) return;

  if (activeBackHandler && typeof btn.offClick === 'function') {
    btn.offClick(activeBackHandler);
    activeBackHandler = null;
  }
  btn.hide();
}

function openTelegramLink(url) {
  const tg = getWebApp();
  if (tg && typeof tg.openTelegramLink === 'function') {
    try {
      tg.openTelegramLink(url);
      return true;
    } catch {
      // Fallback below
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return false;
}

function showScanQrPopup(onScan) {
  const tg = getWebApp();
  if (tg && typeof tg.showScanQrPopup === 'function') {
    try {
      tg.showScanQrPopup({ text: 'Align attendee pass QR code inside frame' }, (qrText) => {
        const shouldClose = onScan(qrText);
        if (shouldClose !== false && typeof tg.closeScanQrPopup === 'function') {
          tg.closeScanQrPopup();
        }
        return true;
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function closeMiniApp() {
  const tg = getWebApp();
  if (tg && typeof tg.close === 'function') {
    try {
      tg.close();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

window.KuriNewTelegram = {
  initTelegram,
  getInitData,
  getTelegramColorScheme,
  setTelegramThemeColors,
  hapticImpact,
  hapticNotification,
  showBackButton,
  hideBackButton,
  openTelegramLink,
  showScanQrPopup,
  closeMiniApp,
};
})();
