"""Prints the agent's reasoning chain to the Terminal in an indented, readable form."""
import json, textwrap
from datetime import datetime
from pathlib import Path

LINE = "─" * 72


def _cut(text, limit):
    text = " ".join(str(text).split())
    return text if len(text) <= limit else text[:limit] + "…"


def _tidy(value):
    """Shorten long strings and lists so a result stays readable. agent.log keeps everything."""
    if isinstance(value, dict):
        # error messages are shown in full: they tell the LLM what to do next
        return {k: v if k == "error" else _tidy(v) for k, v in value.items() if k != "search_suggestions"}
    if isinstance(value, list):
        return [_tidy(v) for v in value[:3]] + ([f"… {len(value) - 3} more"] if len(value) > 3 else [])
    return _cut(value, 110) if isinstance(value, str) else value


def _block(value, pad="      "):
    return textwrap.indent(json.dumps(_tidy(value), indent=2, ensure_ascii=False), pad)


def _wrap(text, pad="      "):
    return "\n".join(textwrap.fill(line, 90, initial_indent=pad, subsequent_indent=pad)
                     for line in str(text).splitlines() if line.strip())


def history_line(step):
    """One line for one item of the history that is sent to the LLM."""
    kind = step.get("type")
    said = "".join(c.get("text", "") for c in step.get("content") or [] if isinstance(c, dict))
    if kind == "user_input":
        return f"User query    : {_cut(said, 70)}"
    if kind == "function_call":
        return f"LLM tool call : {step.get('name')}({_cut(json.dumps(step.get('arguments')), 50)})"
    if kind == "function_result":
        result = "".join(c.get("text", "") for c in step.get("result") or [])
        return f"Tool result   : {step.get('name')} → {_cut(result, 50)}"
    if kind == "model_output":
        return f"LLM response  : {_cut(said, 70)}"
    return f"LLM {kind:<10}: (sent back exactly as received)"


def describe(event):
    kind = event["type"]
    if kind == "question":
        return f"\n{'═' * 72}\nNEW QUERY\n{_wrap(event['text'])}\n{'═' * 72}"
    if kind == "llm":
        past = event.get("history") or []
        rows = "\n".join(f"      {i:>2}. {line}" for i, line in enumerate(past, 1))
        return (f"\n{LINE}\nLLM CALL {event['call']}\n  Sends the whole history "
                f"({event['history_steps']} items):\n{rows}")
    if kind == "llm_reply":
        wants = event["wants"]
        said = f"wants to use: {', '.join(wants)}" if wants else "has the final answer"
        return f"\n  LLM response: {said}"
    if kind == "tool_call":
        return f"\n    ▶ TOOL CALL: {event['name']}\n{_block(event['args'])}"
    if kind == "tool_result":
        mark = "✖ TOOL ERROR" if "error" in event["result"] else "◀ TOOL RESULT"
        return f"\n    {mark}: {event['name']}\n{_block(event['result'])}"
    if kind == "final":
        return f"\n{LINE}\nFINAL RESULT\n{_wrap(event.get('text', ''))}\n{LINE}"
    detail = f"\n{_wrap(event['detail'])}" if event.get("detail") else ""
    return f"\n{LINE}\nERROR\n{_wrap(event.get('text', ''))}{detail}\n{LINE}"


def tool_list(declarations):
    out = [f"\n{LINE}\nTOOLS THE LLM CAN CALL ({len(declarations)})"]
    for n, d in enumerate(declarations, 1):
        params = d["parameters"]
        out.append(f"\n  {n}. {d['name']}\n{_wrap(d['description'])}")
        for name, spec in params["properties"].items():
            need = "required" if name in params.get("required", []) else "optional"
            out.append(f"        - {name} ({spec['type']}, {need}): {spec.get('description', '')}")
    return "\n".join(out) + f"\n{LINE}"


# ---- the same text goes to the Terminal and to a file that starts fresh on every run
TRACE_FILE = Path(__file__).resolve().parent / "agent_trace.txt"
_to_file = False


def start_file():
    global _to_file
    TRACE_FILE.write_text(f"Agent trace, started {datetime.now():%Y-%m-%d %H:%M:%S}\n", encoding="utf-8")
    _to_file = True


def show(text):
    print(text, flush=True)
    if _to_file:
        with TRACE_FILE.open("a", encoding="utf-8") as f:
            f.write(text + "\n")
