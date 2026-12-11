// The use case elements both front-ends draw (`plantuml-import` and `mermaid-import`): an actor is
// a person, a use case an ellipse, a rectangle a plain node. PlantUML's description table and
// Mermaid's `usecase-beta` reader take them from here, so the two imports draw them alike.

/** The kind and shape of a use case element, by its keyword. */
export const USE_CASE_ELEMENTS: Readonly<
  Record<"actor" | "usecase" | "rectangle", { readonly kind: string; readonly shape?: string }>
> = {
  actor: { kind: "node", shape: "person" },
  usecase: { kind: "node", shape: "ellipse" },
  rectangle: { kind: "node" },
};
