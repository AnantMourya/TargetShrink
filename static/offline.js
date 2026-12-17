const dialog = document.getElementById('offlineDialog');
const save = document.getElementById('offlineSave');
const remove = document.getElementById('offlineRemove');
const video = document.getElementById('includeVideo');
const status = document.getElementById('offlineStatus');
const install = document.getElementById('installApp');
const cacheName = 'targetcompress-tools-v1';
const supported = 'serviceWorker' in navigator && 'caches' in window;
let installPrompt;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  install.hidden = false;
});
install.onclick = async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  install.hidden = true;
};

function busy(waiting) {
  save.disabled = remove.disabled = video.disabled = waiting;
}
async function refresh() {
  const saved = await caches.match('/', { cacheName });
  video.checked = !!(await caches.match('/ffmpeg-core.wasm', { cacheName }));
  remove.hidden = !saved;
  save.textContent = saved ? 'Refresh offline copy' : 'Save tools offline';
  status.textContent = saved
    ? video.checked
      ? 'All tools saved on this device.'
      : 'Image and document tools saved. Video encoding needs a connection.'
    : '';
}
document.getElementById('offlineOpen').onclick = async () => {
  dialog.showModal();
  if (save.disabled) return;
  try {
    if (!supported) throw new Error();
    await refresh();
  } catch {
    status.textContent = 'Offline storage is unavailable in this browser.';
    busy(true);
  }
};
save.onclick = async () => {
  busy(true);
  status.textContent = 'Saving tools… Keep this tab open.';
  try {
    await navigator.serviceWorker.register('/sw.js');
    const registration = await navigator.serviceWorker.ready;
    const result = await new Promise((resolve) => {
      const channel = new MessageChannel();
      const timer = setTimeout(
        () => resolve({ error: 'Saving timed out. Reopen Offline access to check the status.' }),
        180000,
      );
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(event.data);
      };
      registration.active.postMessage({ action: 'saveTools', video: video.checked }, [channel.port2]);
    });
    if (result.saved) await refresh();
    else status.textContent = result.error;
  } catch {
    status.textContent = 'Could not save the tools. Reconnect and try again.';
  } finally {
    busy(false);
  }
};
remove.onclick = async () => {
  busy(true);
  try {
    await caches.delete(cacheName);
    await refresh();
    status.textContent = 'Offline copy removed.';
  } catch {
    status.textContent = 'Could not remove the offline copy. Try your browser’s site storage settings.';
  } finally {
    busy(false);
  }
};
