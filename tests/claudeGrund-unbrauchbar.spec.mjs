import { test, expect } from "@playwright/test";
import { claudeGrund } from "../server/agent-messung.mjs";

test("claudeGrund erkennt unbrauchbare KI‑Worker‑Antworten korrekt", async () => {
  const grund = claudeGrund("Antwort des KI-Workers unbrauchbar (Fehlercode 123)");
  expect(grund).toBe("ki_antwort_unbrauchbar");
});
