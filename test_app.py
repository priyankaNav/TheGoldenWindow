"""Offline checks with a scripted fake LLM: python3 -m unittest test_app"""
import io, json, tempfile, unittest, urllib.error, urllib.request
from datetime import date
from pathlib import Path
from unittest import mock
import agent, tools

TODAY = date(2026, 12, 22)


class Tests(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        for name in ("SAVED_FILE", "PAGES_FILE"):
            p = mock.patch.object(tools, name, tmp / f"{name}.json"); p.start(); self.addCleanup(p.stop)

    def test_columns(self):
        f = tools.feed(TODAY)
        ids = {k: [e["id"] for e in f[k]] for k in ("book_now", "coming_up", "in_season")}
        self.assertEqual(ids["in_season"], ["monarchs", "keyhole"])
        self.assertEqual(ids["book_now"], ["firefall", "wildflowers"])
        self.assertEqual(ids["coming_up"], ["poppies", "waterfalls", "whales", "yosemite_summer", "fall_colors"])

    def test_seasons(self):
        f = tools.feed(TODAY)
        self.assertEqual((f["current_season"], f["next_season"]), ("Winter", "Spring"))
        group = lambda g: [e["id"] for e in f["events"] if e["booking_group"] == g]
        self.assertEqual(group("now_and_next"), ["monarchs", "keyhole", "firefall", "wildflowers", "poppies", "waterfalls"])
        self.assertEqual(group("later_but_act_soon"), ["whales", "yosemite_summer", "fall_colors"])
        for name in tools.SEASONS:
            self.assertTrue(any(name in e["seasons"] for e in f["events"]), name)
        self.assertEqual(tools.next_season_end(TODAY), date(2027, 5, 31))
        self.assertEqual(tools.next_season_end(date(2027, 2, 28)), date(2027, 5, 31))
        self.assertEqual(tools.next_season_end(date(2027, 11, 1)), date(2028, 2, 29))

    def test_dates(self):
        r = tools.calculate_book_by("yosemite_summer", today=TODAY)["bookings"][0]
        self.assertEqual(r["status"], "opens 2027-02-15")
        r = tools.calculate_book_by("firefall", today=TODAY)["bookings"][0]
        self.assertEqual((r["booking_opens"], r["status"]), ("2026-02-09", "book immediately"))

    def test_past_season_rolls_forward(self):
        e = tools._event("keyhole", date(2027, 2, 1))
        self.assertEqual(e["start"], "2027-12-15")

    def test_errors_are_helpful(self):
        self.assertIn("Valid ids", tools.run_tool("calculate_book_by", {"event_id": "x"})["error"])
        self.assertIn("1 to 12", tools.run_tool("find_upcoming", {"months_ahead": 40})["error"])
        self.assertIn("YYYY-MM-DD", tools.run_tool("calculate_book_by", {"event_id": "firefall", "trip_date": "soon"})["error"])
        self.assertIn("Wrong arguments", tools.run_tool("find_upcoming", {"x": 1})["error"])
        with mock.patch.object(tools, "_download", side_effect=OSError("offline")):
            self.assertIn("unconfirmed", tools.run_tool("check_official_page", {"event_id": "firefall"})["error"])

    def test_page_change_detected(self):
        with mock.patch.object(tools, "_download", return_value="<p>Horsetail reservation: none</p>"):
            self.assertIsNone(tools.check_official_page("firefall")["changed_since_last_check"])
        with mock.patch.object(tools, "_download", return_value="<p>Horsetail reservation: required</p>"):
            self.assertTrue(tools.check_official_page("firefall")["changed_since_last_check"])

    def test_parking_shown(self):
        self.assertIn("first come", tools.calculate_book_by("keyhole", today=TODAY)["parking"])

    def test_search_web(self):
        reply = {"steps": [{"type": "google_search_result", "result": [{"search_suggestions": "<div>s</div>"}]},
                           {"type": "model_output", "content": [{"type": "text", "text": "Answer",
                            "annotations": [{"type": "url_citation", "url": "https://a.example", "title": "A"}]}]}]}
        with mock.patch.object(tools, "_search_request", return_value=reply):
            r = tools.run_tool("search_web", {"query": "Pismo food"})
        self.assertEqual((r["answer"], r["sources"][0]["url"]), ("Answer", "https://a.example"))
        self.assertIn("empty", tools.run_tool("search_web", {"query": " "})["error"])

    def test_road_report(self):
        page = ("<h1>Road Information</h1><p>This highway information is the latest reported as of Tuesday.</p>"
                "<h3>SR 1</h3><p>1-way controlled traffic at Big Sur (Monterey\nCo)</p>"
                "<p>Lane closed in Laguna Beach (Orange Co)</p>")
        with mock.patch.object(tools, "_download", return_value=page):
            r = tools.run_tool("check_road_conditions", {"event_id": "keyhole"})["roads"][0]
        self.assertEqual(r["lines_for_these_counties"], ["1-way controlled traffic at Big Sur (Monterey Co)"])
        with mock.patch.object(tools, "_download", return_value="<p>Access denied</p>"):
            self.assertIn("unconfirmed", tools.run_tool("check_road_conditions", {"event_id": "keyhole"})["error"])

    def test_loop_carries_history(self):
        seen = []
        replies = [
            {"steps": [{"type": "thought", "signature": "abc"},
                       {"type": "function_call", "id": "1", "name": "find_upcoming", "arguments": {"months_ahead": 3}}]},
            {"steps": [{"type": "function_call", "id": "2", "name": "calculate_book_by", "arguments": {"event_id": "firefall"}}]},
            {"steps": [{"type": "model_output", "content": [{"type": "text", "text": "Book Yosemite lodging."}]}]}]
        def fake(history):
            seen.append(json.loads(json.dumps(history)))
            return replies[len(seen) - 1]
        history = []
        events = list(agent.run("What should I book?", history, llm=fake))
        self.assertEqual(events[-1], {"type": "final", "text": "Book Yosemite lodging."})
        self.assertEqual([len(h) for h in seen], [1, 4, 6])
        self.assertEqual(seen[2][1], {"type": "thought", "signature": "abc"})
        self.assertEqual(len(history), 7)

    def test_other_state(self):
        item = {"name": "Ice <b>Festival</b>", "town": "Stowe", "start": "2027-01-10", "end": "2027-01-20",
                "bookings": [{"what": "Hotel", "lead_days": 30}, {"what": "x", "lead_days": "soon"}],
                "wikipedia": "Stowe, Vermont", "lat": 44.46, "lon": -72.68}
        bad = {"name": "Old", "start": "2025-01-01", "end": "2025-01-02"}
        reply = {"steps": [{"type": "model_output", "content": [{"type": "text",
                 "text": "```json\n" + json.dumps([item, bad]) + "\n```"}]}]}
        cache = Path(tempfile.mkdtemp()) / "c.json"
        with mock.patch.object(tools.places, "CACHE_FILE", cache), mock.patch.dict(tools.PLACE), \
                mock.patch.object(tools, "_search_request", return_value=reply) as search:
            tools.select_place("Vermont", "Stowe", TODAY)
            tools.select_place("Vermont", "Stowe", TODAY)   # cached
            self.assertEqual(search.call_count, 1)
            feed = tools.feed(TODAY)
            self.assertEqual([e["region"] for e in feed["events"]], ["Stowe"])
            self.assertEqual(len(feed["events"][0]["plan"]), 1)
            self.assertTrue(feed["place"]["live"])
            event_id = feed["events"][0]["id"]
            self.assertIn("error", tools.run_tool("check_road_conditions", {"event_id": event_id}))
            with self.assertRaises(tools.ToolError):
                tools.select_place("Narnia", "", TODAY)
        self.assertEqual(tools.feed(TODAY)["place"]["state"], "California")

    def test_busy_retry(self):
        busy = urllib.error.HTTPError("u", 503, "busy", {}, None)
        ok = io.BytesIO(b'{"steps": []}')
        with mock.patch.object(tools.time, "sleep"), \
                mock.patch.object(tools.urllib.request, "urlopen", side_effect=[busy, ok]) as send:
            self.assertEqual(tools.open_with_retry(None, 1), {"steps": []})
            self.assertEqual(send.call_count, 2)
        with mock.patch.object(tools.time, "sleep"), \
                mock.patch.object(tools.urllib.request, "urlopen", side_effect=busy) as send:
            with self.assertRaises(urllib.error.HTTPError):
                tools.open_with_retry(None, 1)
            self.assertEqual(send.call_count, 4)

    def test_search_falls_back_on_quota(self):
        def refuse():
            return urllib.error.HTTPError("u", 429, "quota", {}, io.BytesIO(b"{}"))
        with mock.patch.dict(tools.os.environ, {"GEMINI_API_KEY": "x"}), \
                mock.patch.object(tools.urllib.request, "urlopen",
                                  side_effect=[refuse(), io.BytesIO(b'{"steps": []}')]) as send:
            self.assertEqual(tools._search_request("q"), {"steps": []})
            self.assertEqual(json.loads(send.call_args[0][0].data)["model"], tools.FREE_SEARCH_MODEL)

    def test_tavily_search(self):
        def reply(req, timeout=0):
            self.assertIn("api.tavily.com", req.full_url)
            return io.BytesIO(json.dumps({"results": [{"title": "T", "url": "https://example.com", "content": "c"}]}).encode())
        with mock.patch.dict(tools.os.environ, {"TAVILY_API_KEY": "tvly-test"}), \
                mock.patch.object(tools.urllib.request, "urlopen", reply):
            out = tools.search_web("kauai")
            self.assertEqual(out["sources"][0]["url"], "https://example.com")
            with mock.patch.object(tools, "_gemini_text", return_value="[]") as model:
                text, sources, _ = tools._find_places("P", "in Hawaii", TODAY)
                self.assertEqual((text, len(sources)), ("[]", 1))
                self.assertIn("example.com", model.call_args[0][0])

    def test_backup_model(self):
        sent = []
        def send(req, timeout=0):
            sent.append(json.loads(req.data)["model"])
            if sent[-1] != tools.BACKUP_MODEL:
                raise urllib.error.HTTPError("u", 503, "busy", {}, None)
            return io.BytesIO(b'{"steps": []}')
        req = urllib.request.Request("https://example.invalid", data=json.dumps({"model": "main"}).encode())
        with mock.patch.object(tools.time, "sleep"), mock.patch.object(tools.urllib.request, "urlopen", send):
            self.assertEqual(tools.open_with_backup(req, 1), {"steps": []})
        self.assertEqual(sent, ["main", tools.BACKUP_MODEL])


if __name__ == "__main__":
    unittest.main()
