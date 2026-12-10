import importlib.util
import http.client
import json
import pathlib
import threading
import unittest
from http.server import ThreadingHTTPServer

MODULE = pathlib.Path(__file__).resolve().parents[1] / "app" / "server.py"
SPEC = importlib.util.spec_from_file_location("ml_server", MODULE)
ml = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ml)


class SyntheticModelTests(unittest.TestCase):
    def test_reproducible_disjoint_evaluation(self):
        first = ml.evaluation()
        second = ml.evaluation()
        self.assertEqual(first, second)
        self.assertEqual(first["splits"], {"train": 1536, "validation": 384, "test": 480})
        self.assertIn("Not Validated on Real Student Data", first["evaluationLabel"])
        self.assertTrue(all(0 <= metric["f1"] <= 1 for metric in first["models"].values()))

    def test_prediction_and_validation(self):
        result = ml.predict({"features": {"attendance": 80, "grade": 75, "engagement": 7}, "model": "logistic_regression"})
        self.assertIn(result["risk"], ["low", "medium", "high"])
        self.assertEqual(len(result["factors"]), 3)
        with self.assertRaises(ValueError):
            ml.predict({"features": {"attendance": 120, "grade": 75, "engagement": 7}, "model": "random_forest"})
        with self.assertRaises(ValueError):
            ml.predict({"features": {"attendance": 80, "grade": 75, "engagement": 7, "dropout": 1}})

    def test_internal_http_api_validation_and_responses(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), ml.Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)
            connection.request("GET", "/health")
            response = connection.getresponse()
            self.assertEqual(response.status, 200)
            self.assertEqual(json.loads(response.read())["status"], "ok")
            connection.request("POST", "/predict", json.dumps({"features": {"attendance": 90, "grade": 80, "engagement": 8}}), {"Content-Type": "application/json"})
            response = connection.getresponse()
            self.assertEqual(response.status, 200)
            self.assertIn("risk", json.loads(response.read()))
            connection.request("POST", "/predict", "[]", {"Content-Type": "application/json"})
            response = connection.getresponse()
            self.assertEqual(response.status, 400)
            self.assertIn("JSON object", json.loads(response.read())["error"])
            connection.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
