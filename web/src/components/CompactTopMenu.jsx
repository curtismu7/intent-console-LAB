import { cloneElement, isValidElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import TopMenu from "../top-menu/TopMenu.jsx";


// App-owned keyboard and native-link integration around the pinned TopMenu.
export default function CompactTopMenu({ navigationKey = 0, verify, ...props }) {
  const root = useRef(null);
  const pendingFocus = useRef(false);
  const [sheetNode, setSheetNode] = useState(null);
  const menu = () => root.current?.querySelector('[data-testid="menu-button"]');
  const sheet = () => root.current?.querySelector('[data-testid="menu-sheet"]');
  const dismiss = (expected) => {
    if (!sheet() || (expected && sheet() !== expected)) return;
    pendingFocus.current = true;
    menu()?.focus({ preventScroll: true });
    const opener = menu();
    opener.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  };
  const navigate = (event) => {
    const destination = event.target.closest('a[href^="#"]');
    if (!destination || !sheet()?.contains(destination)) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // Let React finish the link's event. Only close the sheet that received this click;
    // a freshly reopened sheet must not inherit this pending dismissal.
    const current = sheet();
    setTimeout(() => dismiss(current), 0);
  };
  useLayoutEffect(() => {
    if (pendingFocus.current && !sheet()) menu()?.focus({ preventScroll: true });
    pendingFocus.current = false;
  });
  // Destinations close in a task after their own click. Shared sheet tools close
  // themselves, and the sheet identity check prevents a stale close after Reset.
  void navigationKey;
  useEffect(() => {
    let previousSheet = sheet();
    const observer = new MutationObserver(() => {
      const node = sheet();
      // Verify's asynchronous update must never steal focus from a child dialog.
      if (node && node !== previousSheet) node.querySelector('a[href], button, select, input')?.focus({ preventScroll: true });
      previousSheet = node;
      setSheetNode(node);
    });
    if (root.current) observer.observe(root.current, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const key = (event) => {
      if (event.key !== "Escape" || !sheet() || document.querySelector('.rn-backdrop, .fd-backdrop, [role="dialog"][aria-modal="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    };
    const outside = (event) => { if (sheet() && !root.current?.contains(event.target)) dismiss(); };
    const focusOpener = (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (event.target.closest('.sheet__tools a, .sheet__tools button')) menu()?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("click", focusOpener, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("click", focusOpener, true);
    };
  }, []);
  return <span ref={root} className="compact-top-menu" onChange={(event) => {
    if (!sheet()?.contains(event.target) || event.target.tagName !== "SELECT") return;
    pendingFocus.current = true;
    menu()?.focus({ preventScroll: true });
    const opener = menu();
    opener.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  }} onClick={(event) => {
    if (!sheet()?.contains(event.target)) return;
    const external = event.target.closest('a[target="_blank"]');
    if (!external || event.defaultPrevented) return;
    dismiss();
  }}>
    <TopMenu {...props}>{props.children.map((child, index) => isValidElement(child) && child.type === "nav"
      ? cloneElement(child, { key: child.key ?? index, onClickCapture: navigate })
      : child)}</TopMenu>
    {sheetNode && verify ? createPortal(verify, sheetNode) : null}
  </span>;
}
