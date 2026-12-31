# 🇮🇹 Italy Quest

A photo party quiz for a TV and everyone's phones. Build your own game with photos, questions, four-choice or typed answers, optional reveal titles and facts. Players scan the join QR, choose a nickname, and answer on their own device. The host controls rounds, reveals and scores.

## Play on GitHub Pages (online)

1. In this repository, open **Settings → Pages**.
2. Under Build and deployment, select **Deploy from a branch**, choose **main** and **/(root)**, then Save.
3. Open the website that GitHub Pages reports. Click **Build your quiz** to upload pictures and create rounds, or **Host a game** to try the sample.
4. Connect your Mac to the TV with HDMI. Choose **Full screen** in the lobby. Players scan the QR or visit the join link.
5. Start the game when everyone is connected.

Online multiplayer tries two routes simultaneously: direct PeerJS/WebRTC and an encrypted WebSocket relay. The relay uses the free public EMQX test broker; game messages are encrypted in the browser with a room-code-derived key and are not retained by the app. The short code is designed for casual play with trusted guests, not sensitive or confidential data. Do not use real names or private details in your questions. Photos stay on the host device. Public services are best-effort and may be blocked by network restrictions. Test with your actual Wi-Fi and phones before the party. If online connection fails, use the offline Mac mode below. Keep the host tab open, create a new room after refreshing, and have guests use that room’s QR or code. No guest accounts are required.

## Reliable offline / same-Wi-Fi mode (recommended for the party)

- Download the GitHub repository as a ZIP (**Code → Download ZIP**) and unzip it.
- Connect the Mac and all phones to the same trusted Wi-Fi network.
- Open **Terminal**, type `cd ` (with a trailing space), drag the unzipped game folder into Terminal, and hit Enter.
- Run `python3 server.py`. Python 3 is required (install from python.org if not already available). This uses the standard library only, no pip installs or subscriptions.
- The browser opens on the Mac; connect it to the TV with HDMI. Select **Host a game**, then **Create room**. Phones scan the QR or open the displayed local address. They must be on the same Wi-Fi and the Mac must allow incoming connections for Python if prompted.
- If the displayed IP is wrong (VPN or multiple adapters), find the Mac's Wi-Fi IP in System Settings → Wi-Fi → Details → TCP/IP and run `python3 server.py --ip YOUR_WIFI_IP`. Avoid guest Wi-Fi with device isolation.
- Keep Terminal and the host browser open. Control-C in Terminal stops the server.

You can also attempt to double-click `Start-Italy-Quest.command` on macOS; if the ZIP does not retain its executable permission, use the Terminal steps above.

## Design questions

**Build your quiz** now has a visual photo gallery. Drag a group of photo files from Finder anywhere on the home page or quiz editor to open the workshop and automatically import them. You can also use the multiple-file upload button. Additional drops during an import are queued automatically. Uploaded photos stay in the gallery until selected. Click a thumbnail to include it in the game and reveal its question settings; click again to hide it without losing its settings. Use **Select all**, **Deselect all**, **Delete selected**, or **Delete all photos**. Only selected photos count as rounds. Sample text questions are kept out of the lineup when adding photos and can be included separately under Optional text-only questions. Older photo quizzes migrate to a deselected gallery while keeping all saved question content. Deletion removes the photo rounds from the browser quiz, not the original image files. Text-only rounds remain. You can also activate individual photos by clicking **Use photo**. Click **Edit round** to jump to that round’s question and accepted answer. Skipped rounds are saved but not played, and do not need completed answers.

The editor supports photo upload (JPEG, PNG, WebP; HEIC depends on browser support), multiple choice or text answers, time limit, accepted answer variants separated by `|`, custom reveal and fun fact, reorder and removal. The host browser stores your quiz in IndexedDB and compresses photos locally to at most 1800 pixels. The workshop supports up to 150 rounds; browser storage space may limit very large photo collections. **Export quiz** saves the complete quiz including photos in a JSON file; import on another computer or on the other hosting mode. The sample rounds contain text only; replace them with your travel photos. The party-ready code is public if you publish the repository, but your local photos and answers are not uploaded to GitHub or sent to players before reveal.

Correct answers earn 500 points plus up to 500 points based on speed. Write-in answers are case- and accent-insensitive, with punctuation normalized. The host can reveal early; all responses or timer expiry also trigger reveal. Answers lock once. The host advances manually. Guests can join late and refresh the page to rejoin with their saved nickname; keep the host tab open (a host reload ends its in-memory game). This is a casual game for trusted guests, not an anti-cheat tournament.

## Files

- `index.html`, `style.css`, `game.js`: browser game and quiz editor.
- `qr.js`: vendored QRCode for JavaScript, Copyright 2009 Kazuhiko Arase, MIT licensed, adapted from qrcode-terminal.
- `relay.js`: encrypted, best-effort online relay fallback (no photos sent).\n- `server.py`: offline LAN relay.
- `Start-Italy-Quest.command`: optional Mac launcher.

No build process required.

