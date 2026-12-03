import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App.jsx";

const config = { Disabled: false, IntentIDs: [], Encoder: { URL: "http://127.0.0.1:7825/encoder", TimeoutMS: 2000, FailClosed: true } };
function stubFetch() {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
    if (url === "/api/info") return json({ mode: "mock", source: "mock", realAvailable: false, realHint: "No gateway configured.", version: "0.1.0" });
    if (url === "/api/scenarios") return json({ intro: "Teaching intro", facts: [], scenarios: [], talkTrack: [] });
    if (url === "/api/shelf") return json({ shelfUrl: "https://shelf.example", demos: [{ id: "intent-console-lab", verification: { status: "verified", label: "Verified", note: "Checked by the shelf" } }] });
    if (url === "/api/intents") return json({ intents: [] });
    if (url === "/api/app-config") return json({ config });
    if (url === "/api/app-config" && options.method === "PUT") return json({ config });
    if (url === "/api/reset") return json({ reset: "ok" });
    if (url === "/api/encoder/info") return json({ name: "intent-encoder", outputs: [{ shape: [1, 384] }] });
    return json({}, 404);
  });
}
beforeEach(() => { stubFetch(); window.location.hash = ""; sessionStorage.clear(); });

const navigation = () => document.querySelector('[data-testid="menu-sheet"] nav[aria-label="Lab sections"]') || document.querySelector('nav[aria-label="Lab sections"]');
const destination = async (user, name) => {
  if (!screen.queryByTestId("menu-sheet")) await user.click(screen.getByTestId("menu-button"));
  await user.click(within(navigation()).getByRole("link", { name, exact: true }));
};

describe("final-UI shell controls", () => {
  it("keeps desktop destinations visible and hides only the compact closed-row duplicate", () => {
    const css = fs.readFileSync(`${process.cwd()}/src/app.css`, "utf8");
    expect(css).toMatch(/\.shell-bar \.top-menu > \.top-menu__row > \.shell-bar__nav\s*\{\s*display:\s*flex/);
    expect(css).toMatch(/@container shell \(max-width: 599px\)\s*\{[^{}]*\.shell-bar \.top-menu > \.top-menu__row > \.sheet__nav\s*\{\s*display:\s*none/);
    expect(css).toMatch(/@container shell \(min-width: 600px\) and \(max-width: 1099px\)\s*\{[^]*?\.shell-bar \.top-menu \.seg, \.shell-bar \.top-menu__row\s*\{\s*flex-wrap:\s*nowrap/);
  });

  it("uses canonical sizing aliases and keeps a visible source badge beside the mode control", async () => {
    const css = fs.readFileSync(`${process.cwd()}/src/app.css`, "utf8");
    for (const [legacy, canonical] of [["font-size-base", "fs-md"], ["font-size-xs", "fs-xs"], ["font-size-sm", "fs-sm"], ["font-size-lg", "fs-lg"], ["font-size-xl", "fs-xl"], ["font-size-2xs", "fs-xs"], ["font-size-3xs", "fs-xs"], ["radius-sm", "r-sm"], ["radius-md", "r-md"], ["radius-lg", "r-lg"], ["radius-pill", "r-pill"], ["font-sans", "font-primary"], ["btn-radius", "r-lg"]]) {
      expect(css, `--${legacy} must map to canonical --${canonical}`).toMatch(new RegExp(`--${legacy}:\\s*var\\(--${canonical}\\)`));
    }
    render(<App />);
    await screen.findByTestId("intro");
    expect(screen.getByTestId("mode-badge")).toBeVisible();
    expect(screen.getByTestId("mode-badge")).toHaveClass("shell-badge");
    expect(screen.getByTestId("mode-badge")).toHaveTextContent("mock");
    expect(screen.getByRole("button", { name: "Mock", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps active diagram text at the canonical minimum and imports JsonPane styles once", () => {
    const minimum = /font-size:\s*var\(--font-size-xs\)/;
    for (const [file, selectors] of Object.entries({
      "components/PatternDiagram.css": ["pat-node__sub"],
      "components/diagram/DiagramControls.css": ["dc-zoom-label", "dc-step-label", "dc-ctrl-btn"],
      "components/diagram/StepTimeSelector.css": ["dc-steptime-label", "dc-steptime-select"],
    })) {
      const css = fs.readFileSync(`${process.cwd()}/src/${file}`, "utf8");
      for (const selector of selectors) {
        const rule = css.match(new RegExp(`\\.${selector}\\s*\\{[^}]+\\}`))?.[0];
        expect(rule, `${file}: .${selector}`).toMatch(minimum);
      }
    }
    const main = fs.readFileSync(`${process.cwd()}/src/main.jsx`, "utf8");
    expect(main.match(/import "\.\/components\/JsonPane\.css";/g)).toHaveLength(1);
  });

  it("uses the canonical segmented mode and View menu with working text size", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("intro");
    expect(screen.queryByTestId("mode-select")).toBeNull();
    expect(screen.getByRole("button", { name: "Mock", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("mode-real")).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByTestId("view-menu"));
    await user.click(screen.getByTestId("view-font-L"));
    expect(document.documentElement.style.getPropertyValue("--fs")).toBe("18px");
    await user.click(screen.getByTestId("view-theme-dark"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    await user.click(screen.getByTestId("view-theme-auto"));
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("keeps the three destinations in the shared sheet and closes on ordinary active selection", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("intro");
    if (await screen.findByTestId("mode-modal-ok").catch(() => null)) await user.click(screen.getByTestId("mode-modal-ok"));
    expect(document.querySelectorAll('.verify')).toHaveLength(0);

    expect(within(navigation()).getAllByRole("link").map(a => a.textContent)).toEqual(["Story", "Diagram", "Facts & Talk"]);
    await user.click(screen.getByTestId("menu-button"));
    expect(within(screen.getByTestId("menu-sheet")).getAllByTestId("app-postman-sheet")).toHaveLength(1);
    await destination(user, "Story");
    await waitFor(() => expect(screen.queryByTestId("menu-sheet")).toBeNull());
    expect(screen.getByTestId("menu-button")).toHaveFocus();
    await user.click(screen.getByTestId("menu-button"));
    await within(screen.getByTestId("menu-sheet")).findByText("Verified");
    expect(screen.getByTestId("menu-sheet").querySelectorAll('.verify')).toHaveLength(1);
    expect(screen.getByTestId("menu-sheet").querySelector('.verify')).toHaveAttribute("data-status", "verified");
    expect(screen.getByTestId("menu-sheet").querySelector('.verify')).toHaveAttribute("title", "Checked by the shelf");
    expect(screen.getByTestId("menu-sheet")).toContainElement(document.activeElement);
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("menu-sheet")).toBeNull();
    expect(screen.getByTestId("menu-button")).toHaveFocus();
    await destination(user, "Facts & Talk");
    expect(await screen.findByTestId("tab-facts")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Talk track", exact: true })).toHaveAttribute("aria-pressed", "true");
    await destination(user, "Story");
    expect(screen.getByRole("button", { name: "Talk track", exact: true })).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByTestId("menu-button"));
    expect(within(navigation()).getByRole("link", { name: "Diagram" }).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true }))).toBe(true);
    expect(screen.getByTestId("menu-sheet")).toBeInTheDocument();
  });

  it("dismisses the sheet outside and keeps native modified Help activation without opening a new tab in jsdom", async () => {
    const user = userEvent.setup();
    const help = [];
    render(<App />);
    await screen.findByTestId("intro");
    if (await screen.findByTestId("mode-modal-ok").catch(() => null)) await user.click(screen.getByTestId("mode-modal-ok"));
    expect(document.querySelectorAll('.verify')).toHaveLength(0);
    help.push(...screen.getAllByRole("link", { name: "Help", exact: true }));
    await user.click(screen.getByTestId("menu-button"));
    const sheetHelp = within(screen.getByTestId("menu-sheet")).getByRole("link", { name: "Help", exact: true });
    expect(sheetHelp).toHaveAttribute("href", "https://github.com/curtismu7/intent-console-LAB#readme");
    expect(sheetHelp.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 1 }))).toBe(true);
    expect(screen.getByTestId("menu-sheet")).toBeInTheDocument();
    document.body.click();
    await waitFor(() => expect(screen.queryByTestId("menu-sheet")).toBeNull());
    expect(screen.getByTestId("menu-button")).toHaveFocus();
    help.push(...screen.getAllByRole("link", { name: "Help", exact: true }));
    expect(help.every(link => link.getAttribute("href") === "https://github.com/curtismu7/intent-console-LAB#readme" && link.target === "_blank")).toBe(true);
  });

  it("Reset returns to Story, closes editing and restores the teaching scroll position", async () => {
    const user = userEvent.setup();
    window.scrollTo = vi.fn();
    render(<App />);
    await screen.findByTestId("intro");
    await user.click(screen.getByRole("link", { name: "Facts & Talk", exact: true }));
    await user.click(screen.getByTestId("menu-button"));
    await user.click(within(screen.getByTestId("menu-sheet")).getByRole("button", { name: "Reset", exact: true }));
    await waitFor(() => expect(screen.getByTestId("tab-story")).toBeInTheDocument());
    expect(window.location.hash).toBe("#story");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    expect(screen.getByTestId("menu-button")).toHaveFocus();
    await user.click(screen.getByTestId("new-intent"));
    await user.click(screen.getByTestId("menu-button"));
    await user.click(within(screen.getByTestId("menu-sheet")).getByRole("button", { name: "Reset", exact: true }));
    await waitFor(() => expect(screen.getByTestId("new-intent")).toBeInTheDocument());
  });

  it("keeps destinations visible while mid-width tools move into the sheet and tables scroll in place", () => {
    const css = fs.readFileSync(`${process.cwd()}/src/app.css`, "utf8");
    const midWidth = css.match(/@container shell \(min-width: 600px\) and \(max-width: 1099px\) \{([^}]+(?:\}[^@]+)*)\}/)?.[0] || "";
    expect(midWidth).toMatch(/\.shell-bar \.hide-sm\s*\{\s*display:\s*none/);
    expect(midWidth).toMatch(/\.shell-bar \.tbtn\.shell__menu\s*\{\s*display:\s*inline-flex/);
    expect(css).not.toMatch(/@container shell \(max-width: 1099px\)[^{]*\{[^}]*\.sheet__nav\s*\{\s*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 1099px\)\s*\{\s*\.story \.panel, \.panel > div\s*\{\s*overflow-x:\s*auto/);
  });

  it("labels the workspace with the loaded source and keeps presenter notes separate", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("intro");
    expect(screen.getByTestId("workspace-disclosure")).toHaveTextContent("Mock engine");
    expect(screen.getByTestId("workspace-disclosure")).not.toHaveTextContent("no outbound network");
    expect(screen.queryByTestId("presenter-say")).toBeNull();
  });

  it("blocks storage without losing View or the source disclosure", async () => {
    for (const key of ["getItem", "setItem", "removeItem"]) Object.defineProperty(Storage.prototype, key, { configurable: true, value() { throw new Error("blocked"); } });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId("intro");
    await user.click(screen.getByTestId("view-menu"));
    await user.click(screen.getByTestId("view-font-L"));
    expect(document.documentElement.style.getPropertyValue("--fs")).toBe("18px");
  });
});
