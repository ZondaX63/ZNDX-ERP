import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ModulePreview } from "@/components/marketing/ModulePreview";
import { LICENSED_APPS } from "@/lib/apps";

describe("Marketing module previews", () => {
  it.each(LICENSED_APPS)("renders a complete illustrative %s screen without external image assets", app => {
    const { container } = render(<ModulePreview app={app}/>);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(5);
    expect(screen.getByText("Örnek verilerle hazırlanmış uygulama görünümü")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
