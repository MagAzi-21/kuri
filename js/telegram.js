/**
 * Kuri Creatives & Events — Telegram WebApp SDK Wrapper
 * Real Telegram Mini App integration with graceful desktop browser fallback.
 */

(() => {
  const FALLBACK_USER = Object.freeze({
  id: 10029384,
  first_name: 'Mikiyas',
  last_name: 'Abesha',
  username: 'MagAzi_21',
  photo_url: '',
  isFallback: true,
});

function getWebApp() {
  return window.Telegram?.WebApp ?? null;
}

function setTelegramThemeColors(theme) {
  const tg = getWebApp();
  if (!tg) return;
  const headerColor = theme === 'light' ? '#ffffff' : '#000000';
  const bgColor = theme === 'light' ? '#f4f4f5' : '#000000';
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

/**
 * Initialize Telegram WebApp, expand viewport, apply theme,
 * and return the active Telegram user (or desktop fallback user).
 */
function initTelegram() {
  const tg = getWebApp();
  const rawUser = tg?.initDataUnsafe?.user;
  const isTelegramEnv = Boolean(tg && tg.initData && tg.initData.length > 0);

  if (tg) {
    try {
      tg.ready();
      tg.expand();
      setTelegramThemeColors('dark');
    } catch (err) {
      console.warn('[TMA] Telegram SDK fallback mode active:', err);
    }
  }

  const user = rawUser && rawUser.id
    ? {
        id: rawUser.id,
        first_name: rawUser.first_name || 'Builder',
        last_name: rawUser.last_name || '',
        username: rawUser.username || '',
        photo_url: rawUser.photo_url || '',
        isFallback: false,
      }
    : { ...FALLBACK_USER };

  return { tg, user, isTelegramEnv };
}

/**
 * Trigger Telegram HapticFeedback impact.
 * @param {'light'|'medium'|'heavy'} style
 */
function hapticImpact(style = 'light') {
  const hf = getWebApp()?.HapticFeedback;
  if (hf && typeof hf.impactOccurred === 'function') {
    try {
      hf.impactOccurred(style);
    } catch {
      // Ignore outside Telegram
    }
  }
}

/**
 * Trigger Telegram HapticFeedback notification.
 * @param {'success'|'warning'|'error'} type
 */
function hapticNotification(type = 'success') {
  const hf = getWebApp()?.HapticFeedback;
  if (hf && typeof hf.notificationOccurred === 'function') {
    try {
      hf.notificationOccurred(type);
    } catch {
      // Ignore outside Telegram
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
  if (typeof onClick === 'function') {
    activeBackHandler = onClick;
    btn.onClick(activeBackHandler);
  }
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

let activeMainHandler = null;

function showMainButton({
  text,
  color = '#C80000',
  textColor = '#FFFFFF',
  onClick,
}) {
  const btn = getWebApp()?.MainButton;
  if (!btn) return;

  if (activeMainHandler && typeof btn.offClick === 'function') {
    btn.offClick(activeMainHandler);
  }

  btn.setParams({
    text,
    color,
    text_color: textColor,
    is_active: true,
    is_visible: true,
  });

  if (typeof onClick === 'function') {
    activeMainHandler = onClick;
    btn.onClick(activeMainHandler);
  } else {
    activeMainHandler = null;
  }

  btn.show();
}

function hideMainButton() {
  const btn = getWebApp()?.MainButton;
  if (!btn) return;

  if (activeMainHandler && typeof btn.offClick === 'function') {
    btn.offClick(activeMainHandler);
    activeMainHandler = null;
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

function showScanQrPopup(text, onScan) {
  const tg = getWebApp();
  if (tg && typeof tg.showScanQrPopup === 'function') {
    try {
      tg.showScanQrPopup({ text }, (scannedText) => {
        const shouldClose = onScan(scannedText);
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
  setTelegramThemeColors,
  hapticImpact,
  hapticNotification,
  showBackButton,
  hideBackButton,
  showMainButton,
  hideMainButton,
  openTelegramLink,
  showScanQrPopup,
  closeMiniApp,
};
})();
