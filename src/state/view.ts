import type { Viewport } from "@xyflow/react";
import { create } from "zustand";
import type { Target } from "../features/search/search-index";

const initialOpen = new Set<string>();
export const useView = create(() => ({
	open: initialOpen,
	basis: initialOpen,
	focus: null as Viewport | null,
	source: null as Target | null,
	sel: "",
	panel: true,
	highlight: "",
}));

export type View = ReturnType<typeof useView.getState>;
export const fitOptions = { padding: 0.23, maxZoom: 1.25 };
