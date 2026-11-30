import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

// AirGuard Airlines is the default vertical (spec docs/specs/2026-11-28-airline-default-fleet.md): the
// Diagram tab asks the server for the airlines pack, and the text the page starts with is airline text.
const config = { Disabled: false, IntentIDs: [], Encoder: { URL: "http://127.0.0.1:7825/encoder", TimeoutMS: 2000, FailClosed: true } };
let urls;
function stubFetch() {
  urls = [];
  globalThis.fetch = vi.fn(async (url) => {
    urls.push(String(url));
    const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
    if (url === "/api/info") return json({ mode: "mock", source: "mock", simulated: true, realAvailable: false, realHint: null, title: "AI Intents Console Lab", version: "0.1.0" });
    if (url === "/api/scenarios") return json({ title: "AI Intents Console Lab", intro: "i", banner: "b", realBanner: "r", products: [], facts: [], scenarios: [], talkTrack: [] });
    if (url === "/api/intents") return json({ intents: [] });
    if (url === "/api/app-config") return json({ config });
    if (url === "/api/encoder/info") return json({ name: "intent-encoder", outputs: [{ shape: [1, 384] }] });
    return json({}, 404);
  });
}

beforeEach(() => { window.location.hash = ""; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("AirGuard Airlines default", () => {
  it("the Diagram tab requests the airlines vertical", async () => {
    const user = userEvent.setup();
    stubFetch();
    render(<App />);
    await screen.findByTestId("intro");
    await user.click(screen.getByRole("link", { name: "Diagram" }));
    expect(urls).toContain("/api/diagram?vertical=airlines&name=intent-resolution");
    expect(urls.some((u) => u.includes("vertical=retail"))).toBe(false);
  });

  it("the resolver and the encoder probe start with airline text, with an off-topic decoy that is not a flight", async () => {
    stubFetch();
    render(<App />);
    await screen.findByTestId("intro");
    const action = screen.getByTestId("action-input").value;
    expect(action).toBe("refund my cancelled flight to my SkyMiles account");
    const probe = screen.getByTestId("encoder-texts").value;
    expect(probe).toBe("refund my cancelled flight to my SkyMiles account\nwhat is the weather in Chicago");
    for (const old of ["checking", "savings", "book a flight"]) expect(action + probe).not.toContain(old);
  });
});
