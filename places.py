"""Places for any US state or city, found with Google Search through Gemini. Unverified by design."""
import json, re, urllib.parse
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).parent
CACHE_FILE = HERE / "places_cache.json"
REFRESH_DAYS = 7

PROMPT = """Today is {today}. Search the web and list up to 6 seasonal things to do {where}, USA, that are at
their best at some point between today and {until}. Prefer ones where rooms, tickets or tables must be booked ahead.
Reply with ONLY a JSON array, no other text. Each item:
{{"name": "", "town": "", "start": "YYYY-MM-DD", "end": "YYYY-MM-DD", "best": "one short sentence",
"bookings": [{{"what": "Hotel", "lead_days": 30}}], "parking": "one short sentence or 'Not checked'",
"note": "one short caution", "wikipedia": "exact English Wikipedia article title of the place",
"lat": 0.0, "lon": 0.0}}"""


def parse(text):
    start, end = text.find("["), text.rfind("]")
    if start < 0 or end <= start:
        raise ValueError("no list in the reply")
    items = json.loads(text[start:end + 1])
    if not isinstance(items, list):
        raise ValueError("reply is not a list")
    return items


def _words(value, limit=200):
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


def clean(item, state, today):
    """One trustworthy-shaped event, or None. The model's text is never used unchecked."""
    try:
        name = _words(item["name"], 90)
        start, end = date.fromisoformat(item["start"]), date.fromisoformat(item["end"])
    except (KeyError, TypeError, ValueError):
        return None
    if not name or end < start or (end - start).days > 366 or end < today or start > today + timedelta(days=400):
        return None
    bookings = []
    for b in item.get("bookings") or []:
        try:
            days = int(b["lead_days"])
        except (KeyError, TypeError, ValueError):
            continue
        if 0 <= days <= 365 and _words(b.get("what"), 40):
            bookings.append({"what": _words(b.get("what"), 40), "lead_days": days, "basis": "estimate"})
    try:
        lat, lon = float(item["lat"]), float(item["lon"])
        if not (18 <= lat <= 72 and -180 <= lon <= -66):
            lat = lon = None
    except (KeyError, TypeError, ValueError):
        lat = lon = None
    slug = re.sub(r"[^a-z0-9]+", "_", f"{state} {name}".lower()).strip("_")
    return {"id": "x_" + slug, "name": name, "region": _words(item.get("town"), 50) or state,
            "start": start.isoformat(), "end": end.isoformat(), "best": _words(item.get("best")),
            "parking": _words(item.get("parking")) or "Not checked.",
            "note": "Found by web search, not verified. " + _words(item.get("note")),
            "wiki": _words(item.get("wikipedia"), 90), "lat": lat, "lon": lon, "roads": [], "counties": [],
            "keywords": [], "bookings": bookings or [{"what": "Hotel", "lead_days": 30, "basis": "estimate"}],
            "url": "https://www.google.com/search?q=" + urllib.parse.quote_plus(f"{name} {state} official site")}
