# Installing Page One

Page One runs on Apple silicon Macs (macOS 12 or later) and on 64-bit Windows 10 (21H2 or later) and Windows 11. It is not signed by Apple or Microsoft, so each system asks once whether to trust it.

## macOS

1. Download `page-one_<version>_aarch64.dmg` from the [latest release](https://github.com/mdalfianahmad/page-one/releases/latest).
2. Open the disk image and drag **Page One** onto the **Applications** shortcut.
3. Open **Applications** and double-click **Page One**. macOS says it cannot check the app for malicious software. Click **Done** (or **Cancel**).
4. Open **System Settings → Privacy & Security**. Scroll to **Security**. Next to "Page One was blocked", click **Open Anyway**, then confirm with **Open Anyway** again.
5. Page One opens. You do this once; updates do not ask again.

No administrator password is needed. Screenshots of steps 3 and 4, and the macOS version they were taken on, are added by the owner before the first public release.

## Windows

1. Download `page-one_<version>_x64-setup.exe` from the [latest release](https://github.com/mdalfianahmad/page-one/releases/latest).
2. Run it. Windows SmartScreen says it protected your PC. Click **More info**, then **Run anyway**.
3. The installer installs for your user only. It needs no administrator rights.
4. If Microsoft Edge WebView2 is missing, the installer downloads it. This needs an internet connection.

Page One can open `.fountain` files. It does not take them away from another app you already set as their default.

## Updates

Page One checks for a new version at launch and then once a day, downloads it in the background, and shows **Update ready**. It never restarts by itself: the update is installed when you choose **Restart now** or when you quit. Turn this off in settings with **Update automatically**; then it only checks when you choose **Help → Check for updates**. The check sends nothing about you or your scripts.

### Platforms that use the fallback

None. Both macOS and Windows update themselves. A platform marked as fallback (by the release build) only tells you that a new version exists and links to its release page; you then install it by hand as above.

## Uninstall

- **macOS:** quit Page One and move **Page One** from **Applications** to the Trash.
- **Windows:** **Settings → Apps → Installed apps → Page One → Uninstall**.

Uninstalling never touches your scripts. Page One runs no background service, helper, scheduled task, or login item, so nothing keeps running afterwards. Your settings, snapshots, and log stay on disk until you delete their folders, listed below.

## Folders

Page One keeps its own data in these per-user folders, never inside the app. To remove everything after uninstalling, delete them by hand. Your scripts are never stored here.

**macOS**
- Settings: `~/Library/Application Support/com.mdalfianahmad.pageone`
- Snapshots: `~/Library/Application Support/com.mdalfianahmad.pageone/snapshots`
- Log: `~/Library/Logs/com.mdalfianahmad.pageone`

**Windows**
- Settings: `%APPDATA%\com.mdalfianahmad.pageone`
- Snapshots: `%APPDATA%\com.mdalfianahmad.pageone\snapshots`
- Log: `%LOCALAPPDATA%\com.mdalfianahmad.pageone\logs`

In Finder, use **Go → Go to Folder** and paste the path. In Windows, paste the path into the File Explorer address bar.
