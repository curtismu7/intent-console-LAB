import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

// The header shows this lab's own Verified / In progress mark, read from the same /api/shelf call the Shelf link makes (through the lab-proxy that
// call reaches the shelf, whose payload lists every demo with its mark). The lab's own /api/shelf has only { shelfUrl }, so there is no mark then.
const mark = (status, label, extra = {}) => ({ status, label, note: "", updatedAt: "2026-11-15", source: "shipped", ...extra });

function stubFetch(shelfPayload) {
  globalThis.fetch = vi.fn(async (url) => {
    const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
    if (url === "/api/shelf") return json(shelfPayload);
    if (url === "/api/info") return json({ mode: "mock", source: "mock", simulated: true, realAvailable: false, realHint: null, title: "AI Intents Console Lab", version: "0.1.0" });
    if (url === "/api/scenarios") return json({ title: "AI Intents Console Lab", intro: "i", banner: "b", realBanner: "r", products: [], facts: [], scenarios: [], talkTrack: [] });
    if (url === "/api/intents") return json({ intents: [] });
    if (url === "/api/app-config") return json({ config: { Disabled: false, IntentIDs: [], Encoder: { URL: "http://127.0.0.1:7825/encoder", TimeoutMS: 2000, FailClosed: true } } });
    return json({}, 404);
  });
}
beforeEach(() => { window.location.hash = ""; });
afterEach(() => { cleanup(); });

describe("verification mark in the header", () => {
  it("shows this lab's own mark beside the Shelf link, and no other lab's", async () => {
    stubFetch({ shelfUrl: "https://shelf.example", demos: [
      { id: "other-lab", verification: mark("in-progress", "In progress") },
      { id: "intent-console-lab", verification: mark("verified", "Verified", { note: "Every tab walked on the mock" }) },
    ] });
    render(<App />);
    const bar = within(await screen.findByTestId("top-menu"));
    await bar.findByRole("link", { name: "Shelf" });
    await userEvent.click(bar.getByTestId("menu-button"));
    expect(await bar.findByText("Verified")).toBeInTheDocument();
    expect(within(screen.getByTestId("menu-sheet")).getByRole("link", { name: "Shelf" })).toBeInTheDocument();
    expect(bar.queryByText("In progress")).toBeNull();
    expect(document.querySelectorAll(".verify")).toHaveLength(1);
    expect(bar.getByText("Verified").closest(".verify")).toHaveAttribute("title", expect.stringContaining("Every tab walked on the mock"));
  });

  it("shows nothing when the lab is opened on its own port (only { shelfUrl }), or when the shelf has no mark for it", async () => {
    for (const payload of [
      { shelfUrl: "https://shelf.example" },
      { shelfUrl: "https://shelf.example", demos: [{ id: "intent-console-lab", verification: null }] },
      { shelfUrl: "https://shelf.example", demos: [{ id: "intent-console-lab", verification: mark("none", "") }] },
    ]) {
      stubFetch(payload);
      const { unmount } = render(<App />);
      const bar = within(await screen.findByTestId("top-menu"));
      await bar.findByRole("link", { name: "Shelf" });
      await userEvent.click(bar.getByTestId("menu-button"));
      await waitFor(() => expect(screen.queryByTestId("menu-sheet")).not.toBeNull());
      expect(document.querySelector(".verify")).toBeNull(); // the shelf answered, and still no badge
      unmount();
    }
  });
});
