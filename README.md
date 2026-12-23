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
`find_upcoming`, `check_official_page`, `calculate_book_by`, `save_and_remind`, `check_road_conditions` (in `tools.py`).

## Limits
- Event dates are typical windows. Hotel and dinner lead times are estimates.
- Some official pages may refuse or hide text from scripts; the agent then says "unconfirmed".
- The road check shows today's Caltrans report for the listed counties, not a forecast. Local roads are not covered.
- Parking: each event has a `parking` line in `events.json`. If a reservation is introduced, add it to that event's `bookings` so it gets a date.
- Reminders are a star on the page only. No email or notifications.
- Runs on this computer only. Edit `events.json` to add events.
- Test: `python3 -m unittest test_app`
