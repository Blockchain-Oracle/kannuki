Kannuki is the QoreChain wallet a stolen seed phrase can't empty: a post-quantum second key behind your Face ID or fingerprint, never in your 12 words. The web wallet needs no install: [kannuki.xyz](https://kannuki.xyz). These are the two installable builds.

**Chrome extension** (`kannuki-extension-…-chrome.zip`, built by this repository's CI from source)

1. Unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and pick the unzipped folder.
3. Pin Kannuki and open it. Its ID is `iolbidpiiedlnbfamknagghaoclogjmk`.

It is the same wallet in the toolbar, and apps can connect to it and ask for signatures: try it on [kannuki.xyz/connect](https://kannuki.xyz/connect).

**Android app** (`kannuki-android.apk`, package `xyz.kannuki.app`, signed)

1. Download it on the phone and open the file.
2. Android asks once to allow installs from your browser: allow it, then **Install**.
3. Open Kannuki. It runs the wallet full screen and locks it behind your fingerprint.

It is not on Google Play, so Android shows its usual notice for apps installed from a file. Signing certificate SHA-256: `8B:F3:89:E4:29:4C:FF:C7:18:49:7E:3D:06:2A:F2:DD:CE:9D:7A:0F:76:B1:58:27:D6:43:43:4B:9F:69:FE:C2`.

`SHA256SUMS.txt` lists the checksum of each file. Docs: [kannuki.xyz/docs](https://kannuki.xyz/docs).
