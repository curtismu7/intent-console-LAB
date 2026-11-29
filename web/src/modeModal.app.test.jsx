import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

// The Real-or-mock modal (shared mode-modal) replaced the simulation banner: it opens on MOCK or REAL with the lab's own line, closes on Got it,
// stays away for the rest of the browser session, comes back when the mode changes, and the old banner elements are gone. It shows nothing while the mode is unknown.
const config = { Disabled: false, IntentIDs: [], Encoder: { URL: "http://127.0.0.1:7825/encoder", TimeoutMS: 2000, FailClosed: true } };
function stubFetch(mode) {
  let current = mode;
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
    if (url === "/api/info") return json({ mode: current, source: current, simulated: true, realAvailable: true, realHint: null, version: "0.1.0" });
    if (url === "/api/scenarios") return json({ title: "AI Intents Console Lab", intro: "The intro paragraph.", banner: "SIMULATION: server text", realBanner: "REAL MODE: server text", products: [], facts: [], scenarios: [], talkTrack: [] });
    if (url === "/api/intents") return json({ intents: [] });
    if (url === "/api/app-config") return json({ config });
    if (url === "/api/mode") { current = JSON.parse(opts.body).source; return json({ source: current }); }
    return json({}, 404);
  });
}
beforeEach(() => { window.location.hash = ""; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the Real-or-mock modal", () => {
  it("opens on MOCK with the SIMULATION line, keeps the intro, and leaves no banner element", async () => {
    stubFetch("mock");
    render(<App />);
    const modal = await screen.findByTestId("mode-modal");
    expect(modal).toHaveAttribute("data-mode", "mock");
    expect(modal).toHaveTextContent(/MOCK/);
    expect(modal).toHaveTextContent(/SIMULATION: the intent table, encoder and diagram are mock\/stand-in/);
    expect(modal).toHaveTextContent(/not a trained model/);
    expect(screen.getByTestId("intro")).toHaveTextContent("The intro paragraph.");
    for (const id of ["banner", "sim-banner", "real-banner"]) expect(screen.queryByTestId(id)).toBeNull();
    expect(document.querySelector("main > .banner")).toBeNull();
  });

  it("opens on REAL when the lab is in Real, and says what stays simulated", async () => {
    stubFetch("real");
    render(<App />);
    const modal = await screen.findByTestId("mode-modal");
    expect(modal).toHaveAttribute("data-mode", "real");
    expect(modal).toHaveTextContent(/REAL/);
    expect(modal).toHaveTextContent(/the verdict shown is the gateway's own/);
    expect(modal).toHaveTextContent(/intent table, the encoder probe and the diagram are still simulations/);
  });

  it("Got it closes it for the session; a remount does not bring it back", async () => {
    stubFetch("mock");
    const { unmount } = render(<App />);
    fireEvent.click(await screen.findByTestId("mode-modal-ok"));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
    unmount();
    render(<App />);
    await screen.findByTestId("intro");
    expect(screen.queryByTestId("mode-modal")).toBeNull();
  });

  it("switching Mock to Real shows REAL even though MOCK was dismissed", async () => {
    const user = userEvent.setup();
    stubFetch("mock");
    render(<App />);
    fireEvent.click(await screen.findByTestId("mode-modal-ok"));
    await user.selectOptions(screen.getByTestId("mode-select"), "real");
    await waitFor(() => expect(screen.getByTestId("mode-modal")).toHaveAttribute("data-mode", "real"));
  });

  it("shows no modal while the mode is unknown: /api/info failing leaves it closed", async () => {
    stubFetch("mock");
    const ok = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, opts) => (url === "/api/info" ? { ok: false, status: 500, json: async () => { throw new Error("down"); } } : ok(url, opts)));
    render(<App />);
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
  });
});
