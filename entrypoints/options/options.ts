import {
  LOCAL_TRANSCRIPT_STORAGE_KEY,
  REOPEN_OPTIONS_STORAGE_KEY,
  transcriptHostInstallCommand,
} from '@/src/utils/localTranscript';

const requestNativeMessaging = () =>
  chrome.permissions.request({ permissions: ['nativeMessaging'] });

// 許可した直後は Service Worker に API が生えていないことがある。
// そのときは拡張機能を再起動し、再起動後に background が設定画面を開き直す
const reloadIfNeeded = async (response: { needsReload?: boolean } | undefined) => {
  if (!response?.needsReload) return false;
  await chrome.storage.local.set({ [REOPEN_OPTIONS_STORAGE_KEY]: true });
  chrome.runtime.reload();
  return true;
};

// オプションページの初期化
document.addEventListener('DOMContentLoaded', async () => {
  const notionSecretInput = document.getElementById('notionSecret') as HTMLInputElement;
  const notionDatabaseIdInput = document.getElementById('notionDatabaseId') as HTMLInputElement;
  const localTranscriptInput = document.getElementById('localTranscriptEnabled') as HTMLInputElement;
  const installCommandElement = document.getElementById('installCommand') as HTMLPreElement;
  const pingButton = document.getElementById('pingHost') as HTMLButtonElement;
  const pingStatusElement = document.getElementById('pingStatus') as HTMLSpanElement;
  const saveButton = document.getElementById('save') as HTMLButtonElement;
  const statusElement = document.getElementById('status') as HTMLSpanElement;

  const copyInstallCommandButton = document.getElementById('copyInstallCommand') as HTMLButtonElement;
  const installCommand = transcriptHostInstallCommand(chrome.runtime.id);
  installCommandElement.textContent = installCommand;
  copyInstallCommandButton.addEventListener('click', async () => {
    await navigator.clipboard.writeText(installCommand);
    copyInstallCommandButton.textContent = 'コピーしました';
    setTimeout(() => {
      copyInstallCommandButton.textContent = 'コピー';
    }, 2000);
  });

  // 保存されている設定を読み込む
  const result = await chrome.storage.local.get(['notion', LOCAL_TRANSCRIPT_STORAGE_KEY]);

  // Notion設定を読み込む
  if (result.notion) {
    notionSecretInput.value = result.notion.secret || '';
    notionDatabaseIdInput.value = result.notion.databaseId || '';
  }
  localTranscriptInput.checked = Boolean(result[LOCAL_TRANSCRIPT_STORAGE_KEY]?.enabled);

  const showPingResult = (ok: boolean, text: string) => {
    pingStatusElement.style.color = ok ? '#10b981' : '#dc2626';
    pingStatusElement.textContent = text;
  };

  pingButton.addEventListener('click', async () => {
    // permissions.request はユーザー操作の直後でないと失敗するので、他の await より先に呼ぶ
    if (!(await requestNativeMessaging())) {
      showPingResult(false, 'nativeMessaging の権限が許可されませんでした');
      return;
    }
    showPingResult(true, '確認中…');
    const response = await chrome.runtime.sendMessage({ type: 'local-transcript-ping' });
    if (await reloadIfNeeded(response)) {
      showPingResult(true, '権限を反映するため拡張機能を再起動します…');
      return;
    }
    if (response?.ok) {
      showPingResult(true, `接続できました ✅ 保存先: ${response.dir}`);
    } else {
      showPingResult(false, response?.error ?? '接続できませんでした');
    }
  });

  // 保存ボタンのクリックイベント
  saveButton.addEventListener('click', async () => {
    const localTranscriptEnabled = localTranscriptInput.checked;
    // permissions.request はユーザー操作の直後でないと失敗するので、他の await より先に呼ぶ
    if (localTranscriptEnabled && !(await requestNativeMessaging())) {
      statusElement.style.color = '#dc2626';
      statusElement.textContent = '字幕保存に必要な権限が許可されませんでした';
      return;
    }

    const notionSecret = notionSecretInput.value.trim();
    const notionDatabaseId = notionDatabaseIdInput.value.trim();

    // Notion設定を保存（両方揃っていない場合は未設定として削除する）
    if (notionSecret && notionDatabaseId) {
      await chrome.storage.local.set({
        notion: {
          secret: notionSecret,
          databaseId: notionDatabaseId
        }
      });
    } else {
      await chrome.storage.local.remove('notion');
    }

    await chrome.storage.local.set({
      [LOCAL_TRANSCRIPT_STORAGE_KEY]: { enabled: localTranscriptEnabled },
    });

    if (localTranscriptEnabled) {
      const response = await chrome.runtime.sendMessage({ type: 'local-transcript-ping' });
      if (await reloadIfNeeded(response)) return;
    }

    statusElement.style.color = '';
    statusElement.textContent = "保存しました ✅";
    setTimeout(() => {
      statusElement.textContent = "";
    }, 2000);
  });
});
