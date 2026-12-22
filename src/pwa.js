// PWA podpora Tiny Synth: registrace service workeru a tlačítko instalace.
// Manifest je v public/manifest.webmanifest, service worker generuje build (vite.config.js).

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('Service worker se nepodařilo zaregistrovat:', error);
    });
  });
}

/**
 * Tlačítko „Instalovat“ ukáže, jen když prohlížeč nabídne instalaci
 * (beforeinstallprompt – Chromium na Androidu i desktopu). Na iOS a Firefoxu
 * zůstane skryté a aplikace se instaluje přes nabídku prohlížeče.
 */
export function setupInstallPrompt(button) {
  if (!button) return;
  let deferred = null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    button.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferred = null;
    button.hidden = true;
  });

  button.addEventListener('click', async () => {
    if (!deferred) return;
    const promptEvent = deferred;
    deferred = null;
    button.hidden = true;
    try {
      promptEvent.prompt();
      await promptEvent.userChoice;
    } catch {
      // Uživatel nebo prohlížeč instalaci odmítl – aplikace funguje dál v prohlížeči.
    }
  });
}
