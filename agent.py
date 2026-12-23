"""Agent loop. Every LLM call carries the whole history (stateless, store=False)."""
import json, os, urllib.error, urllib.request
from datetime import date
import tools

API = "https://generativelanguage.googleapis.com/v1beta/interactions"
MAX_CALLS = 10

SYSTEM = """You help plan California seasonal outings. Today is {today}.
Use the tools for every date, event and rule; never calculate or recall them yourself.
For a booking question: find events, check the official page of the ones you recommend, then calculate dates.
If a page cannot be read, say the details are unconfirmed and give the link.
Before recommending a trip within two weeks, or when asked about driving, check road conditions.
For trip or booking questions, also say what is known about parking reservations.
The current season is {season} and the next is {next_season}. Booking answers cover those two, plus any
later trip whose booking opens or is due before the next season ends.
Say which dates are estimates. Never promise a lower price. Save only when asked. Answer briefly."""


class LLMError(Exception):
    pass


def system_prompt(today):
    i = tools.SEASONS.index(tools.season_of(today.month))
    return SYSTEM.format(today=today.isoformat(), season=tools.SEASONS[i], next_season=tools.SEASONS[(i + 1) % 4])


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
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        hint = {400: "Check the key and model name.", 401: "Check your API key.", 403: "Check your API key.",
                404: "Set GEMINI_MODEL in .env to a current model.", 429: "Rate limit. Wait a minute."}.get(e.code, "")
        raise LLMError(f"Gemini error {e.code}. {hint} {e.read().decode(errors='replace')[:300]}")
    except (urllib.error.URLError, TimeoutError) as e:
        raise LLMError(f"Could not reach Gemini: {e}. Check your internet connection.")


def run(question, history, llm=call_gemini):
    """Yields trace events. history is updated only if the whole turn succeeds."""
    steps = history + [{"type": "user_input", "content": [{"type": "text", "text": question}]}]
    for n in range(1, MAX_CALLS + 1):
        yield {"type": "llm", "call": n, "history_steps": len(steps)}
        try:
            reply = llm(steps)
        except LLMError as e:
            yield {"type": "error", "text": str(e)}
            return
        new = reply.get("steps") or []
        steps.extend(new)   # keep model steps exactly as received
        calls = [s for s in new if s.get("type") == "function_call"]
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
            steps.append({"type": "function_result", "name": c.get("name"), "call_id": c.get("id"),
                          "result": [{"type": "text", "text": json.dumps(result)}]})
    yield {"type": "error", "text": f"Stopped after {MAX_CALLS} LLM calls. Ask a narrower question."}
