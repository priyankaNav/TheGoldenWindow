"""Agent loop. Every LLM call carries the whole history (stateless, store=False)."""
from pathlib import Path
import json, os, urllib.error, urllib.request
from datetime import date
import tools
import terminal

API = "https://generativelanguage.googleapis.com/v1beta/interactions"
MAX_CALLS = 10

# the advisor brief is kept word for word in system_prompt.md; the rules below tie it to this app
BRIEF = (Path(__file__).parent / "system_prompt.md").read_text(encoding="utf-8")
APP_RULES = """## How this app runs (these lines win where they differ from the advice above)

You are helping with {place}. Today is {today}. The current season is {season} and the next is {next_season}.
Your only tools are find_upcoming, check_official_page, calculate_book_by, save_and_remind, check_road_conditions and search_web. There is no route timer, weather or ticket tool, so call travel times estimates and say what is unverified.
Each request states the exact line format the app can display. Follow it exactly, without markdown. Put the verdict, timing arithmetic, sources, links, fallbacks and recheck points on "Note:" lines. After a new itinerary, make the last line "Note: What would you like to add, remove or change?"
The app does not collect travel dates yet. Do not stop to ask for them: plan anyway, mark times as suggested and say the plan is provisional until dates are confirmed.
Saving and replacing trips is done by the app's own buttons. Do not ask about saving.
Use the tools for dates, events and rules. If the place is not the hand-checked California list, say its details come from web search and are unverified.
For a booking question: find events, check the official page of the ones you recommend, then calculate dates. Check road conditions before recommending a drive within two weeks, or when asked about driving. Speak about closures only for the roads the road tool lists in roads_checked; for any other road say it was not checked. Say what is known about parking reservations. Never promise a lower price."""


class LLMError(Exception):
    def __init__(self, message, detail=""):
        super().__init__(message)
        self.detail = detail


def system_prompt(today):
    i = tools.SEASONS.index(tools.season_of(today.month))
    where = tools.FOCUS or ", ".join(filter(None, [tools.PLACE["city"], tools.PLACE["state"]]))
    return BRIEF + "\n" + APP_RULES.format(place=where, today=today.isoformat(), season=tools.SEASONS[i], next_season=tools.SEASONS[(i + 1) % 4])


def call_gemini(history):
    key = os.environ.get("GEMINI_API_KEY")
    if not key or key == "paste_your_key_here":
        raise LLMError("No API key. Put GEMINI_API_KEY=... in the .env file in this folder, then restart.")
    body = {"model": os.environ.get("GEMINI_MODEL", "gemini-3.8-flash"), "store": False,
            "system_instruction": system_prompt(date.today()),
            "input": history, "tools": tools.DECLARATIONS}
    req = urllib.request.Request(API, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    try:
        return tools.open_with_backup(req, 90)
    except urllib.error.HTTPError as e:
        # the page gets a plain message; the technical detail goes to the Terminal and agent.log
        hint = {400: "Check the key and model name.", 401: "Check your API key.", 403: "Check your API key.",
                404: "Set GEMINI_MODEL in .env to a current model.", 429: "Rate limit."}.get(e.code, "")
        detail = f"Gemini error {e.code}. {hint} {e.read().decode(errors='replace')[:300]}"
        raise LLMError(tools.BUSY_MESSAGE if e.code in (429, *tools.BUSY) else tools.FAILED_MESSAGE, detail)
    except (urllib.error.URLError, TimeoutError) as e:
        raise LLMError("We couldn't connect just now. Please check your internet and ask again.",
                       f"Could not reach Gemini: {e}")


def run(question, history, llm=call_gemini):
    """Yields trace events. history is updated only if the whole turn succeeds."""
    steps = history + [{"type": "user_input", "content": [{"type": "text", "text": question}]}]
    for n in range(1, MAX_CALLS + 1):
        yield {"type": "llm", "call": n, "history_steps": len(steps),
               "history": [terminal.history_line(s) for s in steps]}
        try:
            reply = llm(steps)
        except LLMError as e:
            yield {"type": "error", "text": str(e), "detail": e.detail}
            return
        new = reply.get("steps") or []
        steps.extend(new)   # keep model steps exactly as received
        calls = [s for s in new if s.get("type") == "function_call"]
        yield {"type": "llm_reply", "call": n, "wants": [c.get("name") for c in calls]}
        if not calls:
            text = "".join(c.get("text", "") for s in new if s.get("type") == "model_output"
                           for c in s.get("content") or [])
            if not text:
                yield {"type": "error", "text": "The model returned no answer. Try asking again."}
                return
            history[:] = steps
            yield {"type": "final", "text": text}
            return
        for c in calls:
            yield {"type": "tool_call", "name": c.get("name"), "args": c.get("arguments")}
            result = tools.run_tool(c.get("name"), c.get("arguments"))
            yield {"type": "tool_result", "name": c.get("name"), "result": result}
            result = {k: v for k, v in result.items() if k != "search_suggestions"}   # page only, not the LLM
            steps.append({"type": "function_result", "name": c.get("name"), "call_id": c.get("id"),
                          "result": [{"type": "text", "text": json.dumps(result)}]})
    yield {"type": "error", "text": f"Stopped after {MAX_CALLS} LLM calls. Ask a narrower question."}
