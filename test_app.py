"""Offline checks with a scripted fake LLM: python3 -m unittest test_app"""
import json, tempfile, unittest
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


if __name__ == "__main__":
    unittest.main()
