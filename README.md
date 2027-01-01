# 🇮🇹 Italy Quest

A photo party quiz for a TV and everyone's phones. Build your own game with photos, questions, four-choice or typed answers, optional reveal titles and facts. Players scan the join QR, choose a nickname, and answer on their own device. The host controls rounds, reveals and scores.

## Play on GitHub Pages (online)

1. In this repository, open **Settings → Pages**.
2. Under Build and deployment, select **Deploy from a branch**, choose **main** and **/(root)**, then Save.
3. Open the website that GitHub Pages reports. Click **Build your quiz** to upload pictures and create rounds, or **Host a game** to try the sample.
4. Connect your Mac to the TV with HDMI. Choose **Full screen** in the lobby. Players scan the QR or visit the join link.
5. Start the game when everyone is connected.

Online multiplayer uses a dedicated hosted HTTPS room server. Players can connect over Wi-Fi or cellular internet; no account or app is required. This replaces the unreliable peer-to-peer and public relay services. The server receives only live game questions, nickname, score, answers and compact drawing submissions. Photos and the saved quiz stay on the host browser. Use nicknames, not sensitive details; anyone with the room code can see the active round. Rooms expire after four hours of inactivity or are deleted when the host ends the game. Keep the host tab open and create a new room after refreshing. For reliable private offline play, use the Mac launcher below.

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

The editor supports photo upload (JPEG, PNG, WebP; HEIC depends on browser support), multiple choice or text answers, time limit, accepted answer variants separated by `|`, custom reveal and fun fact, reorder and removal. The host browser stores your quiz in IndexedDB and compresses photos locally to at most 1800 pixels. The workshop supports up to 150 saved photos and round entries, all of which may be active rounds; browser storage space may limit very large photo collections. **Export quiz** saves the complete quiz including photos in a JSON file; import on another computer or on the other hosting mode. The sample rounds contain text only; replace them with your travel photos. The party-ready code is public if you publish the repository, but your local photos and answers are not uploaded to GitHub. Only Spot the Location and GIF Reaction images are shared over the room server during their round; its correct location stays on the host until reveal.

For multiple-choice questions, check one or more correct options. When more than one is marked, choose **Select all that apply (points per correct answer)** (default) or **Any one correct answer earns points**. In select-all mode, players can toggle choices and lock in their selection; each correct choice earns a speed-weighted score, each incorrect choice cancels one correct choice, and points cannot fall below zero. For example, two correct choices are worth up to 2,000 points; one correct choice alone earns up to 1,000. All correct options are highlighted at reveal. Existing single-answer quizzes continue to work, and both rules can be used for Appearing Photo rounds.

Each net correct answer earns 100 points plus up to 900 points based on speed, decreasing linearly as time runs out (1,000 at the start, 550 halfway, 100 at the deadline). Wrong or unanswered single-answer questions earn zero. Multi-answer questions award partial credit, and a four-correct-answer question can earn up to 4,000 points. Speed uses the time the room server receives the answer in online mode. The host sees the fastest correct player after each reveal, and players see their speed bonus. Write-in answers are case- and accent-insensitive, with punctuation normalized. The host can reveal early; all responses or timer expiry also trigger reveal. Answers lock once. The host advances manually. Guests can join late and refresh the page to rejoin with their saved nickname; keep the host tab open (a host reload ends its in-memory game). This is a casual game for trusted guests, not an anti-cheat tournament.

## Game lineup and Appearing Photo

Every selected photo, multiple-choice question, write-in question, and drawing challenge counts as one round. The game lineup supports any number of rounds up to the existing 150-entry library capacity. A compact list shows the actual order. Drag its handle or select a destination round number to reorder; use **Insert round here** between rows to add any type. Removing a round from the lineup does not delete its photo or settings. Existing quizzes retain their selected photos and gain the three drawing rounds on first migration.

Each selected image offers **Instant photo** or **Appearing Photo**. The latter locks the timer to 20 seconds; choose either **Multiple choice** or **Type the answer**. For typed guesses, enter accepted answer variants separated by `|` (for example, Rome | Roma). The TV uses a progressively finer pixelation and randomly revealed tiles while players guess. Correct guesses still earn more points the sooner they arrive, and the clear photo appears at reveal. Photos remain on the host device.

## Drawing rounds

Draw Italy, the Italian flag, or Michelangelo’s Statue of David are independent, reorderable rounds. Players draw with a finger, undo or clear, and submit. The flag challenge offers a 3:2 color board with freely switchable colors, brush, flood-fill bucket, undo and clear. It judges color order, coverage and proportions. Italy uses a simplified outline; David uses a detailed pose and silhouette traced from a real front-facing statue photograph. The photo and traced reference are revealed after drawing submissions. Photo: [Jörg Bittner Unna, CC BY 3.0](https://commons.wikimedia.org/wiki/File:%27David%27_by_Michelangelo_JBU05.JPG). Each drawing round has its own gallery, judging and up to 1,000 points, then advances to the next configured round. The judging is approximate, not professional art assessment.

## Characters & live rankings

Guests select one of 58 original animated Italian-themed mascots (food, landmarks, everyday Italy, art and history, and nature) at the nickname screen. Filter by theme, search by name, or choose Surprise me. The same character follows the player into the lobby, quiz, drawing gallery and final podium; the choice is remembered on that device. Incorrect or missed answers trigger disappointed reactions; correct answers trigger celebration. The host can select **Show rankings** after each quiz answer reveal for a dedicated TV scoreboard with live ranks, points gained and rank movement. Players see their own rank on their controller. Tied scores share the same rank; the overall winner (or tied winners) is shown with a celebratory podium. Reduced-motion preferences are respected. Nicknames are limited to 23 characters to carry the character selection through the existing room protocol.

## Files

- `index.html`, `style.css`, `game.js`: browser game and quiz editor.
- `qr.js`: vendored QRCode for JavaScript, Copyright 2009 Kazuhiko Arase, MIT licensed, adapted from qrcode-terminal.
- `relay.js`: legacy relay implementation; no longer loaded by the online game.
- `server.py`: offline LAN relay.
- `Start-Italy-Quest.command`: optional Mac launcher.

No build process required.



## Practice and Spot the Location

On the TV lobby, select **Practice all question types** after players join. Thirteen optional warm-ups cover single-choice, select-all, any-correct, typed, standard photo, appearing photo (choice and typed), tap-location, freehand drawing, color fill, and GIF reactions. Random prompts, shuffled answers, sample illustrations, and alternate drawing objects avoid giving away saved quiz answers. Practice points do not count toward the real game; use **Skip remaining practice** at any time. Players stay in the same room and the real round count starts at 1.

In the workshop, insert **Spot the Location** or select it on an existing photo. Upload a map or picture, type the prompt, click the correct spot, and set the radius as a percentage of the shorter image side. Players tap the image and can reposition their guess before locking it in. The TV reveals the target zone and numbered player pins, ranked by distance. Guesses inside the radius earn full accuracy credit; near misses earn partial credit, and speed adds points. Location photos are resized if necessary and shared only through the current room during the round, rather than written to GitHub. Room data expires after four hours of inactivity and is removed when the host ends the game.


## GIF Reaction rounds

In **Build your quiz**, choose any gallery photo and select **GIF Reaction** from its photo mode, or insert a **GIF Reaction (photo + voting)** round between other rounds and upload a photo. Add an optional custom reaction prompt and select the submission time (90 seconds by default).

- Each player sees the prompt photo and privately searches a two-column animated GIF picker. All GIFs opens the complete public GIPHY website when no Web API key is configured. Copy a GIF link and return to the round to paste and select it. With an enabled GIPHY Web API key, All GIFs searches the full catalog directly in the game, with 48 results per request and scroll-to-load pagination; Quick Picks and Commons remain alternative sources. Tap any result, preview it, and lock it in. Internet access is needed for GIF search and playback, including in local Wi-Fi mode.
- When all players submit, the time runs out, or the host presses **Reveal GIFs**, all entries appear in a shuffled, anonymous TV gallery.
- The host presses **Open voting on phones** after everyone has seen the entries. There is one 30-second vote per player, excluding their own GIF. Non-submitters can still vote; if there are no eligible voters, the host can proceed directly to results. Reveal results early at the host's discretion.
- Each vote gives the creator one point on the regular game scoreboard. The highest-voted entry or entries win the round; ties share the win. No extra speed points apply. In practice mode, vote scores are shown but do not affect the main scoreboard.

GIF links are shared only in the live room once the host reveals the gallery, and the photo is shared during the round. The game displays links to GIF sources, including Wikimedia Commons creator and license details. Choose party-friendly GIFs. External GIF searches and playback depend on the respective providers. To enable the full GIPHY search catalog, obtain a public Web API key from the GIPHY developer dashboard and enter it once in **Build your quiz → GIF search settings** and select **Test & enable**. GIPHY beta keys are limited to 100 API calls per hour across the room; website search and link import are available as a fallback if the quota is reached. This browser-stored client key is shared with players during GIF submission, so it is visible to participants; it is not included in quiz exports or the repository. No key is required for Quick Picks or Commons.

## Private builder test on a phone (no room)

- On the device where you built your quiz, open **Build your quiz → Test quiz** to play the current selected lineup without creating or joining a room. To test one configured round, use **Test round** on that round's settings card. You can also select **Test quiz** from the home screen or host setup.
- The solo view combines the normal phone controls with the photo, correct answer and reveal that normally appear on the TV. Timers and scoring work locally. Use the round selector, **Previous round**, **Retry this round**, or **Next round** to check any part of your quiz. Missing or incomplete rounds must be corrected before they can be tested.
- To test on a different phone, export the quiz from the builder, transfer the JSON file to your phone, open Italy Quest, select **Test quiz → Import quiz to test**, and select the file. This imports only the test session and does not replace the quiz saved on your phone.
- All test rounds, choices and score previews stay on the device. No room or multiplayer messages are created; the saved builder data is unchanged. GIF searches still require internet, but GIF Reaction test rounds include animated demo reactions and simulated votes so the gallery and voting can be checked without other players.
