// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { catalog } from "@data";
import { MountPicker } from "./MountDialog";

afterEach(cleanup);

const agent = catalog.profiles.find((p) => p.id === "guilde-noire-agent-sombre-2")!;

describe("MountPicker", () => {
  it("propose la monture du peuple d'origine choisi pour l'Agent sombre", () => {
    render(<MountPicker cat={catalog} rider={agent} origin="kherops" onSet={() => {}} />);
    expect(screen.getAllByRole("button").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Koelod/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Quagga/)).toBeNull();
  });

  it("n'en propose aucune quand le peuple d'origine n'a pas de monture", () => {
    render(<MountPicker cat={catalog} rider={agent} origin="fangs" onSet={() => {}} />);
    expect(screen.getByText("Aucune monture éligible pour cette figurine.")).toBeTruthy();
  });
});
