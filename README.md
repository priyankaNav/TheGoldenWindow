# Season Agent (California), version 1

## Run it (needs Python 3.9 or newer, nothing to install)
1. Open `.env` (hidden on Mac: press Cmd+Shift+. in Finder) and replace `paste_your_key_here` with your Gemini API key (from Google AI Studio). Remove the key before you submit or share the folder.
2. In this folder: `python3 server.py`  (Windows: `python server.py`)
3. Open http://localhost:8000

The booking list and season columns work without a key. Asking a question needs one.

## Try
- What should I book now?
- When should I book for the firefall?
- Is the road to Pfeiffer Beach open?
- Save Yosemite summer camping and remind me.

## Tools
`find_upcoming`, `check_official_page`, `calculate_book_by`, `save_and_remind`, `check_road_conditions`, `search_web` (in `tools.py`).

## Limits
- Event dates are typical windows. Hotel and dinner lead times are estimates.
- Some official pages may refuse or hide text from scripts; the agent then says "unconfirmed".
- The road check shows today's Caltrans report for the listed counties, not a forecast. Local roads are not covered.
- Parking: each event has a `parking` line in `events.json`. If a reservation is introduced, add it to that event's `bookings` so it gets a date.
- Reminders are a star on the page only. No email or notifications.
- Runs on this computer only. Edit `events.json` to add events.
- Test: `python3 -m unittest test_app`

Pick any US state (and city) to see places found by web search; these are not verified and use your Gemini key. State outlines: us-atlas (ISC licence).
City lists: GeoNames (CC BY 4.0), via the all-the-cities package.
Each query, LLM call, tool call, tool result and final answer prints in the Terminal and is saved to agent.log (not committed to git). The web page shows only answers.
Free web search: add TAVILY_API_KEY=... to .env (free key at https://app.tavily.com). Without it, Google Search through Gemini is used.

## Show the agent working in the Terminal

- `python3 demo.py` runs two queries and prints every LLM call, the history it carries, each tool call and result, and the final answer.
- `python3 demo.py --errors` prints the tool list, their schemas and each error message (no key needed).
- The same readable output is saved in `agent_trace.txt`, overwritten each time the server or demo starts.

## Saved trips

After a plan appears, the app asks whether to save it. Saving keeps the plan in Chrome (local storage) until you delete it and confirm. Clearing the browser's site data also removes it.

PDFs are made with jsPDF 4.2.1 (MIT, `static/jspdf.LICENSE.txt`).

## Chrome extension (no server)

The `extension` folder is a standalone copy: the agent and its tools run inside Chrome (`extension/core.js`).

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose the `extension` folder. After an update, press the reload arrow on its card.
3. Pin Golden Window from the puzzle-piece menu, then click its icon.
4. Enter your Gemini key (and Tavily key, if you have one) under **⚙ Keys**. They are kept in this Chrome profile,
   not encrypted, so do not share the profile. Removing the extension deletes the keys and saved trips.

The step trace is written to `Downloads/GoldenWindow/agent_trace.txt`. It starts fresh each time the tab is opened
and is rewritten after every question. Trips saved on the `localhost` website do not appear in the extension.

The extension does not read `.env`. The Python version and the extension are separate copies, so a change to one
(including `events.json`) does not reach the other.

## System prompt

The advisor brief is in `system_prompt.md` (the extension has its own copy, `extension/system_prompt.md`). Edit both, then restart the server or reload the extension. A few app rules (tools, line format, saving) are added after it in `agent.py` and `extension/core.js`.
