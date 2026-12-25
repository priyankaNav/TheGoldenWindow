"""Shows the agent working in the Terminal.

    python3 demo.py            two queries through the real LLM (needs the key in .env)
    python3 demo.py "..."      your own question
    python3 demo.py --errors   each tool's schema and error message (no LLM, no key needed)
"""
import sys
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


def main(args):
    server.load_env()
    terminal.start_file()
    terminal.show(terminal.tool_list(tools.DECLARATIONS))
    if args == ["--errors"]:
        for name, bad in BAD_CALLS:
            terminal.show(terminal.describe({"type": "tool_call", "name": name, "args": bad}))
            terminal.show(terminal.describe({"type": "tool_result", "name": name, "result": tools.run_tool(name, bad)}))
        return
    history = []                      # shared, so query 2 carries everything from query 1
    for question in ([" ".join(args)] if args else QUESTIONS):
        terminal.show(terminal.describe({"type": "question", "text": question}))
        for event in agent.run(question, history):
            terminal.show(terminal.describe(event))
            if event["type"] == "error":
                return


if __name__ == "__main__":
    main(sys.argv[1:])
