import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, ThemeToggle } from "@/components/Theme";

const key = "noxstock.theme";

describe("ZNDX theme", () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) });
  });
  afterEach(() => {
    document.documentElement.classList.remove("dark");
    vi.unstubAllGlobals();
  });

  it("switches the document theme and persists the existing preference key", () => {
    document.documentElement.classList.add("dark");
    const first = render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Açık temaya geç" }));
    expect(document.documentElement).not.toHaveClass("dark");
    expect(localStorage.getItem(key)).toBe("light");
    first.unmount();

    render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Koyu temaya geç" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem(key)).toBe("dark");
  });
});
