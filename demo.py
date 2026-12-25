"""Shows the agent working in the Terminal.

    python3 demo.py            two queries through the real LLM (needs the key in .env)
    python3 demo.py "..."      your own question
    python3 demo.py --log      every assignment example in one file, logs/llm_log.txt, with the full history
    python3 demo.py --errors   each tool's schema and error message (no LLM, no key needed)
"""
import json
import sys
from datetime import date
from pathlib import Path
import agent, server, terminal, tools

QUESTIONS = [
    "I want to see the monarch butterflies. Check the official page and tell me when to book a hotel.",
    "Using what you already found, how are the roads to get there?",
]

BAD_CALLS = [
    ("find_upcoming", {"months_ahead": 40}),
    ("check_official_page", {"event_id": "nope"}),
    ("calculate_book_by", {"event_id": "monarchs", "trip_date": "next Friday"}),
    ("save_and_remind", {}),
    ("check_road_conditions", {"event_id": "nope"}),
    ("search_web", {"query": ""}),
    ("book_hotel", {}),
]


LOG_FILE = Path(__file__).resolve().parent / "logs" / "llm_log.txt"
BAR = "=" * 60
LOG_QUESTIONS = [   # each inner list is one conversation: later queries carry the earlier ones
    QUESTIONS,
    ["Check the official page for the monarch butterflies, work out the date I must book by, "
     "check the road conditions, and save it with a reminder."],
    ["What food festivals are on in Monterey this weekend?"],
]


def as_json(value):
    return json.dumps(value, ensure_ascii=False)


def history_item(step):
    """One item of the history sent to the LLM, on one line, with all of its text."""
    kind = step.get("type")
    said = "".join(c.get("text", "") for c in step.get("content") or [] if isinstance(c, dict))
    if kind == "user_input":
        return "User: " + " ".join(said.split())
    if kind == "function_call":
        return "LLM Response: " + as_json({"tool_name": step.get("name"), "tool_arguments": step.get("arguments")})
    if kind == "function_result":
        return f"Tool Result ({step.get('name')}): " + "".join(c.get("text", "") for c in step.get("result") or [])
    if kind == "model_output":
        return "LLM Response: " + as_json({"answer": said})
    return f"LLM {kind}: (sealed by Google, sent back exactly as received)"


def tool_lines(name, args, result=None):
    result = tools.run_tool(name, args) if result is None else result
    result = {k: v for k, v in result.items() if k != "search_suggestions"}
    return [f"Calling tool: {name}({args})", "Tool Result: " + as_json(result)]


def log_conversation(questions, write, llm):
    history = []
    for question in questions:
        write(f"\n{BAR}\nUser: {question}\n{BAR}")
        sent = []

        def remember(steps):
            sent[:] = steps          # what this call carried
            return llm(steps)

        for event in agent.run(question, history, llm=remember):
            kind = event["type"]
            if kind == "llm_reply":
                write(f"\n--- Iteration {event['call']} ---")
                write(f"History sent to the LLM ({len(sent)} items):")
                for n, step in enumerate(sent, 1):
                    write(f"  {n}. {history_item(step)}")
            elif kind == "tool_call":
                call = event
                write("LLM Response: " + as_json({"tool_name": event["name"], "tool_arguments": event["args"]}))
            elif kind == "tool_result":
                for line in tool_lines(call["name"], call["args"], event["result"]):
                    write(line)
            elif kind == "final":
                write("LLM Response: " + as_json({"answer": event["text"]}))
                write(f"\n{BAR}\nAgent Answer: {event['text']}\n{BAR}")
            elif kind == "error":
                sys.exit(f"\nStopped: {event.get('text')} {event.get('detail', '')}\nThe log is not complete. Run it again.")


def full_log(llm=agent.call_gemini):
    LOG_FILE.parent.mkdir(exist_ok=True)
    with LOG_FILE.open("w", encoding="utf-8") as f:
        def write(text):
            print(text, flush=True)
            f.write(text + "\n")

        write(terminal.tool_list(tools.DECLARATIONS).strip())
        for questions in LOG_QUESTIONS:
            log_conversation(questions, write, llm)
        write(f"\n{BAR}\nError messages: bad tool calls made on purpose (no LLM)\n{BAR}")
        for name, bad in BAD_CALLS:
            write("")
            for line in tool_lines(name, bad):
                write(line)


def main(args):
    server.load_env()
    if args == ["--log"]:
        return full_log()
    terminal.start_file()
    terminal.show(terminal.tool_list(tools.DECLARATIONS))
    if args == ["--errors"]:
        return bad_calls()
    ask([" ".join(args)] if args else QUESTIONS)


if __name__ == "__main__":
    main(sys.argv[1:])
