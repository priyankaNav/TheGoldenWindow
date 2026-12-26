# Golden Window

A trip planner for any US state that helps you go while the season is still on.

[![Watch the Golden Window demo on YouTube](docs/assets/readme-video.jpg)](https://youtu.be/v1F1qbzAj8E)

## The story

Life gets busy. The seasons change, and one day you hear that the butterflies have left, the flowers are gone, or every room near the waterfall is taken. Golden Window is for that moment, before it happens.

**You start with a few questions.** Where are you leaving from? Where do you want to go? Will you drive or fly, and for how many days? The first time, it also asks what you enjoy: trails, lakes, water sports, snow, shows, or just sitting back.

**It plans your days.** Each day has a morning, an afternoon and an evening. It looks for the well-known spots first and tries to order them so you are not late for a sunrise or sunset. After a long travel day, it keeps the sunrise for a later morning.

**It tells you what not to miss.** "Good to know" lists the tips, warnings first. "Bookings" lists the nights to reserve. From the top of the page you can open your route in Google Maps (or search flights) and download a PDF.

**You talk to it.** Ask a question in the chat under your itinerary. Ask for a change and it shows the new plan, which you can save or discard. You can also tick suggestions to add them.

**It remembers your trip.** Press Save, and the trip waits on the home page until you delete it and confirm.

## Why it is an agent, not just a chatbot

A language model alone can guess dates, road conditions and booking deadlines. Golden Window gives it tools and calls it in a loop: each call carries the question, earlier replies, tool calls and tool results, until it has an answer.

| Tool | What it does |
| --- | --- |
| `find_upcoming` | Lists what is in season soon |
| `check_official_page` | Reads the official page for a place |
| `calculate_book_by` | Works out the date to book by, in code |
| `save_and_remind` | Saves an event with a reminder |
| `check_road_conditions` | Reads today's Caltrans road report |
| `search_web` | Searches the web |

California has a list of places checked by hand. Other states and picked cities come from web search and are not verified. It is AI advice: travel times are estimates, so check times, prices and closures before you go.

## LLM logs: which tools the agent used

**Demo video:** [Watch Golden Window on YouTube](https://youtu.be/v1F1qbzAj8E)

All of them are in one file, [logs/llm_log.txt](logs/llm_log.txt), from real runs of `python3 demo.py --log` on
24 December 2026. It shows the question, every LLM call with the
history it carries, each tool call and result, and the final answer.

| Example | Question | Tools used, in order | LLM calls |
| --- | --- | --- | --- |
| 1a | I want to see the monarch butterflies. Check the official page and tell me when to book a hotel. | `find_upcoming`, `check_official_page`, `calculate_book_by` | 3 |
| 1b | Using what you already found, how are the roads to get there? (same conversation) | `check_road_conditions` | 2 |
| 2 | Check the official page for the monarch butterflies, work out the date I must book by, check the road conditions, and save it with a reminder. | `find_upcoming`, `check_official_page`, `calculate_book_by`, `check_road_conditions`, `save_and_remind` | 6 |
| 3 | What food festivals are on in Monterey this weekend? | `find_upcoming`, `search_web` | 3 |

The app uses Gemini's native function calling; the log writes each call as JSON so it is easy to read.

What these runs got wrong or could not show:

- `check_official_page` got back mostly the site's menu text, so the page did not confirm anything about the butterflies.
- `check_road_conditions` reads Highway 1 only and found no lines for San Luis Obispo county. That does not prove the
  road is clear, and US-101 was not checked.
- Web search results, including event names and dates, are not verified.

## Bring your own key

Golden Window does not come with an API key. You use your own, and any usage limits or charges are on your account.

- **Gemini key (needed to ask questions and plan trips):** get it from [Google AI Studio](https://aistudio.google.com/apikey).
- **Tavily key (optional, for web search):** get it from [Tavily](https://app.tavily.com). Without it, Google Search through Gemini is used.

In the Chrome extension, enter keys under **⚙ Keys**. In the Python version, put them in `.env`. Never commit or share your keys.

## Run it (needs Python 3.9 or newer, nothing to install)
1. Copy `.env.example` to `.env` (hidden on Mac: press Cmd+Shift+. in Finder), then replace `paste_your_key_here` with your Gemini API key (from Google AI Studio). Remove the key before you submit or share the folder.
2. In this folder: `python3 server.py`  (Windows: `python server.py`)
3. Open http://localhost:8000

The booking list and season columns work without a key. Asking a question needs one.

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
The copy in `extension/` has one unused output option removed, because it loaded a script from the web.

## Chrome extension (no server)

The `extension` folder is a standalone copy: the agent and its tools run inside Chrome (`extension/core.js`).

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose the `extension` folder. After an update, press the reload arrow on its card.
3. Pin Golden Window from the puzzle-piece menu, then click its icon.
4. Enter your Gemini key (and Tavily key, if you have one) under **⚙ Keys**. They are kept in this Chrome profile,
   not encrypted, so do not share the profile. Removing the extension deletes the keys and saved trips.

The step trace file is off by default, because Chrome shows a download each time it is written. Tick it under
**⚙ Keys** to write `Downloads/GoldenWindow/agent_trace.txt` after every question. Trips saved on the `localhost` website do not appear in the extension.

The extension does not read `.env`. The Python version and the extension are separate copies, so a change to one
(including `events.json`) does not reach the other.

## System prompt

The advisor brief is in `system_prompt.md` (the extension has its own copy, `extension/system_prompt.md`). Edit both, then restart the server or reload the extension. A few app rules (tools, line format, saving) are added after it in `agent.py` and `extension/core.js`.

## License

The code is under the [MIT License](LICENSE). Some parts have their own terms: jsPDF (MIT), us-atlas state outlines (ISC),
GeoNames city lists (CC BY 4.0), and photos from Wikimedia Commons, which keep the license on each photo's page.
