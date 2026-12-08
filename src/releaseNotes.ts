import { withBridgeDeadline } from './bridgeDeadline';
import type { EvenAppBridge } from '@evenrealities/even_hub_sdk';

const DISMISSED_KEY = 'g2-timer:release-notes-2.2';
const DISMISSED = 'yes';

function dismissedLocally(): boolean {
  try { return localStorage.getItem(DISMISSED_KEY) === DISMISSED; } catch { return false; }
}

export async function showReleaseNotes(bridge: EvenAppBridge | null): Promise<void> {
  const dialog = document.querySelector<HTMLDialogElement>('#release-notes');
  const checkbox = document.querySelector<HTMLInputElement>('#dismiss-release-notes');
  const form = dialog?.querySelector('form');
  if (!dialog || !form || !checkbox || dismissedLocally()) return;

  if (bridge) {
    try {
      if (await withBridgeDeadline(bridge.getLocalStorage(DISMISSED_KEY)) === DISMISSED) return;
    } catch {}
  }

  form.addEventListener('submit', () => {
    if (!checkbox.checked) return;
    try { localStorage.setItem(DISMISSED_KEY, DISMISSED); } catch {}
    if (bridge) {
      void withBridgeDeadline(bridge.setLocalStorage(DISMISSED_KEY, DISMISSED)).catch(() => {});
    }
  }, { once: true });
  dialog.showModal();
}
