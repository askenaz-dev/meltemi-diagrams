import type { Range, TextEdit } from "@meltemi/diagrams-language";
import type {
  AnimationEffect,
  ElementKind,
  LineStyle,
  ListLayout,
  Point,
  StoryActionKind,
  TextFormat,
} from "@meltemi/diagrams-model";

/**
 * A structured change requested by a visual tool. Every operation names the diagram, model or
 * story it applies to; element and relation names refer to ids in that diagram.
 */
export type EditOperation =
  | {
      readonly kind: "setPosition";
      readonly diagram: string;
      readonly element: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "setSize";
      readonly diagram: string;
      readonly element: string;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly kind: "setRoute";
      readonly diagram: string;
      /** A named relation; anonymous relations must be materialised first. */
      readonly relation: string;
      /**
       * A compass port, `auto`, or a port the source element declares; null writes the bare
       * element, letting the layout choose, and removes the route when nothing else is left in it.
       */
      readonly from?: string | null;
      /** The same for the target. */
      readonly to?: string | null;
      /** The point of `from`'s compass side, a percentage; the end is free without it. */
      readonly fromPosition?: number;
      /** The point of `to`'s compass side, a percentage. */
      readonly toPosition?: number;
      readonly via: readonly Point[];
    }
  | {
      readonly kind: "setLabelAnchor";
      readonly diagram: string;
      readonly relation: string;
      /** Percentage along the route, 0 to 100. */
      readonly at: number;
      readonly offset: Point;
    }
  | {
      readonly kind: "setRelationLabel";
      readonly diagram: string;
      readonly relation: string;
      readonly label: string | null;
    }
  | {
      readonly kind: "renameElement";
      readonly diagram: string;
      readonly element: string;
      readonly newId: string;
    }
  | {
      readonly kind: "materializeRelationId";
      readonly diagram: string;
      /** The key of the relation, such as `orders->db#1`. */
      readonly relationKey: string;
      readonly id: string;
    }
  | {
      readonly kind: "removeElement";
      readonly diagram: string;
      readonly element: string;
      readonly cascade: boolean;
    }
  | {
      /**
       * Writes `place` statements from an arrangement and turns `layout auto` into
       * `layout assisted`. `unplaced` fills in missing places. `all` rearranges every given
       * element and reroutes connectors. `materialize` preserves drawn positions and written routes.
       */
      readonly kind: "arrange";
      readonly diagram: string;
      /** Centres of the arranged elements, including placed groups when overwriting places. */
      readonly positions: ReadonlyMap<string, Point>;
      /** New sizes of placed and sized groups when overwriting places. */
      readonly sizes?: ReadonlyMap<string, { readonly width: number; readonly height: number }>;
      /**
       * With `all`, the drawn points of relations by key, ends included, in diagram coordinates:
       * the bends between the ends are written as the route's `via`, the ends left free.
       */
      readonly routes?: ReadonlyMap<string, readonly Point[]>;
      readonly scope: "unplaced" | "all" | "materialize";
      /**
       * Also writes `place` and `size` for the groups in `positions` and `sizes` (free diagrams,
       * where group children are placed inside their group). Hosts pass the positions of group
       * children relative to the interior of their group (`LayoutResult.origins`).
       */
      readonly writeGroups?: boolean;
    }
  | {
      /** Several operations planned as one edit and one undo step (`planBatch`). */
      readonly kind: "batch";
      readonly operations: readonly EditOperation[];
    }
  | {
      /**
       * Declares a new element after the last declaration of the diagram or of `parent`, or before
       * the declaration at `index`, with a generated `<kind><n>` id when `id` is absent, and writes
       * `place` and `size` when given. A child of a list group gets no `place`: the list places it.
       */
      readonly kind: "createElement";
      readonly diagram: string;
      readonly elementKind: ElementKind;
      readonly id?: string;
      readonly label?: string;
      /** The element's `place`, in the interior coordinates of `parent`; ignored in a list group. */
      readonly at?: Point;
      readonly size?: { readonly width: number; readonly height: number };
      readonly parent?: string;
      /**
       * The position among the declarations of the parent's block (or of the diagram body) at
       * which the new declaration goes: before the declaration at that index, after the last when
       * it is absent or past the end. A whole number from 0.
       */
      readonly index?: number;
      /**
       * A colour token such as `@sticky` (written bare) or a colour such as `#f8bbd0` (quoted),
       * written as `style <id> { fill … }` after the declaration, in the same statement as `icon`
       * and `shape`.
       */
      readonly fill?: string;
      /** A new group of a free diagram that is a list: `group <id> "<label>" { layout column }`. */
      readonly layout?: ListLayout;
      /** The icon reference of an `icon` or the path of an `image` (free diagrams). */
      readonly source?: string;
      /** An icon for the element's style, written as `style <id> { icon "…" }` after it. */
      readonly icon?: string;
      /**
       * A shape of `BOX_SHAPES` for a free `box` or a flow `node`, written in the same style
       * statement as `icon` (`style <id> { shape hexagon }`); `rounded`, the default, writes none.
       */
      readonly shape?: string;
      /**
       * A note's attachment, written as `on <element>` after its text: the id of an element of the
       * diagram, or an entity path the view draws. Only notes take it.
       */
      readonly attachedTo?: string;
      /**
       * A note's text format (decision 0078): `code` writes `textFormat code` in the note's style
       * statement, with `icon`, `shape` and `fill`; `plain`, the default, writes none. Only notes
       * take it.
       */
      readonly textFormat?: TextFormat;
    }
  | {
      /**
       * Writes the `on <element>` clause of a note after its text, replaces the target of an
       * existing one, or removes it when `element` is null, in the same declaration.
       */
      readonly kind: "attachNote";
      readonly diagram: string;
      readonly note: string;
      readonly element: string | null;
    }
  | {
      /**
       * Declares a free line, `line <id> from (x, y) to (x, y) [via [...]]`, with a generated
       * `line<n>` id when `id` is absent, in the diagram body or in `parent`'s block; its points are
       * in that parent's interior coordinates. `styles` go in one `style` statement in the same edit.
       */
      readonly kind: "createLine";
      readonly diagram: string;
      readonly from: Point;
      readonly to: Point;
      readonly via?: readonly Point[];
      readonly parent?: string;
      readonly id?: string;
      readonly label?: string;
      readonly styles?: readonly { readonly property: string; readonly value: string }[];
    }
  | {
      /**
       * Moves the points of a free line, in its parent's interior coordinates: the `from` and `to`
       * tuples, and a `via` list after `to`, inserted or removed as bends appear or go.
       */
      readonly kind: "setLinePoints";
      readonly diagram: string;
      readonly element: string;
      readonly from: Point;
      readonly to: Point;
      readonly via: readonly Point[];
    }
  | {
      /**
       * Declares a pen stroke, `pen <id> [(x, y), …]`, with a generated `pen<n>` id when `id` is
       * absent, after the last declaration of the diagram body or of `parent`'s block. Its points
       * are in that parent's interior coordinates, one at least, each coordinate rounded to a
       * tenth; the list is on one line when the statement fits in 100 columns and filled over
       * several lines otherwise, as the formatter prints it. `style` goes in one `style` statement
       * in the same edit: beside the pen, or with the diagram's styles when it goes in a group.
       */
      readonly kind: "createPen";
      readonly diagram: string;
      readonly points: readonly Point[];
      readonly parent?: string;
      readonly id?: string;
      readonly style?: PenStyle;
    }
  | {
      /**
       * Moves the points of a pen stroke, in its parent's interior coordinates: number by number
       * when the count is unchanged (comments kept), the whole list otherwise, printed as
       * `createPen` prints it.
       */
      readonly kind: "setPenPoints";
      readonly diagram: string;
      readonly element: string;
      readonly points: readonly Point[];
    }
  | {
      /**
       * Adds a relation; with ports it is named and routed. `line` and `heads` choose the token:
       * `->`, `-->`, `<->`, `<-->`, or the lines `--` and `---`.
       */
      readonly kind: "createRelation";
      readonly diagram: string;
      readonly from: string;
      readonly to: string;
      readonly line: LineStyle;
      /** `both` for `<->` or `<-->`, `none` for the lines `--` or `---`; a head at the end otherwise. */
      readonly heads?: "none" | "both";
      readonly label?: string;
      readonly id?: string;
      readonly fromPort?: string;
      readonly toPort?: string;
      /** The point of `fromPort`'s compass side, a percentage. */
      readonly fromPosition?: number;
      /** The point of `toPort`'s compass side, a percentage. */
      readonly toPosition?: number;
    }
  | {
      /** Renames a named relation and every reference to it. */
      readonly kind: "renameRelation";
      readonly diagram: string;
      readonly relation: string;
      readonly newId: string;
    }
  | {
      /** Deletes a relation (by id or key) with its route, label, styles and animations. */
      readonly kind: "removeRelation";
      readonly diagram: string;
      readonly relation: string;
    }
  | {
      /** Moves one end of a relation to another element or port, updating its route. */
      readonly kind: "reconnectRelation";
      readonly diagram: string;
      readonly relation: string;
      readonly end: "from" | "to";
      readonly element: string;
      /** Omitted keeps a compatible port. Null lets the layout choose. */
      readonly port?: string | null;
      /** The point of `port`'s compass side, a percentage. */
      readonly position?: number;
    }
  | {
      /**
       * Turns a relation around: the source and the target of a flow relation or a sequence
       * message (by id or key) swap, its route turns with them and its label stays where it is
       * drawn; a free line (by id) has its points reversed. Styles, effects and tags stay.
       */
      readonly kind: "reverseRelation";
      readonly diagram: string;
      readonly relation: string;
    }
  | {
      /**
       * Removes what `layout auto` ignores: the `place` of every arranged element and group (bands
       * and what lists hold keep theirs) and the `via` lists of routes, removing a route or a
       * `placement` block left with nothing.
       */
      readonly kind: "clearPlacement";
      readonly diagram: string;
    }
  | {
      /** Switches a relation between `->` (solid) and `-->` (dashed). */
      readonly kind: "setRelationLine";
      readonly diagram: string;
      readonly relation: string;
      readonly line: LineStyle;
    }
  | {
      /**
       * Sets the label of an element; an implicit element gains a declaration where it keeps its
       * place in the order of elements (a sequence diagram's columns).
       */
      readonly kind: "setElementLabel";
      readonly diagram: string;
      readonly element: string;
      readonly label: string;
    }
  | {
      /** Sets or (with `null`) removes the description of an element or relation. */
      readonly kind: "setDescription";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation";
      readonly description: string | null;
    }
  | {
      /** Sets the classes of an element or relation block; an empty list removes the statement. */
      readonly kind: "setClasses";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation";
      readonly classes: readonly string[];
    }
  | {
      /** Rewrites a declaration as another kind, keeping id, label and block. */
      readonly kind: "setElementKind";
      readonly diagram: string;
      readonly element: string;
      readonly elementKind: Exclude<ElementKind, "group">;
    }
  | {
      /**
       * Sets or (with `null`) removes one style property of an element or relation, splitting a
       * statement shared by several targets when needed.
       */
      readonly kind: "setStyleProperty";
      readonly diagram: string;
      readonly target: string;
      /** `event`: a note or a fragment of a sequence diagram, by id. */
      readonly targetKind: "element" | "relation" | "event";
      readonly property: string;
      readonly value: string | number | null;
    }
  | {
      /**
       * Makes sure the target has an `animate` statement with `effect`, splitting a statement
       * shared with other targets, and sets or (with `null`) removes one of its properties.
       * Times are in milliseconds.
       */
      readonly kind: "setAnimation";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation" | "event";
      readonly effect: AnimationEffect;
      readonly property?: "duration" | "repeat" | "delay" | "direction" | "particles" | "color";
      readonly value?: string | number | null;
    }
  | {
      /** Removes the target's `animate` statement with `effect`, or the target from it. */
      readonly kind: "removeAnimation";
      readonly diagram: string;
      readonly target: string;
      readonly effect: AnimationEffect;
    }
  | {
      /**
       * Sets the time of a story action, writing or replacing `over <n>ms` or the time of `hold`.
       * `path` is the scene index, then action indexes through `parallel` blocks; a path of the
       * scene index alone is the scene's transition.
       */
      readonly kind: "setStoryTiming";
      readonly story: string;
      readonly path: readonly number[];
      readonly durationMs: number;
    }
  | {
      /** Sets the scene total by its final top-level hold, without rescaling other actions. */
      readonly kind: "setSceneDuration";
      readonly story: string;
      readonly scene: string;
      readonly durationMs: number;
    }
  | {
      /** Removes one story and, after consent, the export profiles that target it. */
      readonly kind: "removeStory";
      readonly story: string;
      readonly cascade: boolean;
    }
  | {
      /** Sets the human-readable title, or removes it with null, preserving the story id. */
      readonly kind: "setStoryTitle";
      readonly story: string;
      readonly title: string | null;
    }
  | {
      /** Sets/removes the scene's optional display title, preserving its stable id. */
      readonly kind: "setSceneTitle";
      readonly story: string;
      readonly scene: string;
      readonly title: string | null;
    }
  | {
      /** Removes a scene and clears the following scene's orphaned incoming overlap. */
      readonly kind: "removeScene";
      readonly story: string;
      readonly scene: string;
    }
  | {
      /** Sets incoming overlap in milliseconds; zero restores sequential placement. */
      readonly kind: "setSceneOverlap";
      readonly story: string;
      readonly scene: string;
      readonly durationMs: number;
    }
  | {
      /** Sets the incoming transition kind and optional duration. */
      readonly kind: "setSceneTransition";
      readonly story: string;
      readonly scene: string;
      readonly transition: "cut" | "fade" | "morph";
      readonly durationMs?: number;
    }
  | {
      /**
       * Appends an action to a scene: `reveal`, `hide`, `highlight`, `focus`, `camera` or `trace`
       * with ids of the scene's view (`all` for `focus` and `camera`), or `hold` with a time.
       */
      readonly kind: "insertStoryAction";
      readonly story: string;
      readonly scene: string;
      readonly action: Exclude<StoryActionKind, "parallel">;
      readonly targets: readonly string[];
      readonly all?: boolean;
      readonly durationMs?: number;
    }
  | {
      /**
       * Moves one top-level story action, including a whole `parallel` block, within its scene.
       * `path` is exactly [scene index, action index]; `index` is its final sibling index.
       * Durations, nesting, scene headers and transitions stay unchanged.
       */
      readonly kind: "reorderStoryAction";
      readonly story: string;
      readonly path: readonly number[];
      readonly index: number;
    }
  | {
      /** Removes the story action at `path` (see `setStoryTiming`). */
      readonly kind: "removeStoryAction";
      readonly story: string;
      readonly path: readonly number[];
    }
  | {
      /**
       * Appends `story <id> for <diagram> { scene <scene> { } }` after the last top-level
       * statement of the file: a story of one empty scene, to fill from the canvas.
       */
      readonly kind: "createStory";
      /** A diagram of the file, of any profile. */
      readonly diagram: string;
      /** The new story's id; the first of `story1`, `story2`… the file does not use by default. */
      readonly id?: string;
      /** Written as `title "…"` inside the new block. */
      readonly title?: string;
      /** The id of its scene; `scene1` by default. */
      readonly scene?: string;
    }
  | {
      /** Adds an empty scene after `after`, or at the end of the story. */
      readonly kind: "insertScene";
      readonly story: string;
      readonly id: string;
      readonly title?: string;
      readonly after?: string;
    }
  | {
      /**
       * Declares `theme <id> { extends "<base>" }` after the file's last theme, or after its header
       * and imports. Without `extends`, the theme extends the default theme.
       */
      readonly kind: "createTheme";
      readonly theme: string;
      readonly extends: string | null;
    }
  | {
      /**
       * Sets a token of a theme block of the file: replaces the written value, or adds the
       * token's statement. Colours and strings are written quoted, times in milliseconds.
       */
      readonly kind: "setThemeToken";
      readonly theme: string;
      readonly token: string;
      readonly value: string | number;
    }
  | {
      /** Removes a token's statement from a theme block, so the base theme's value applies. */
      readonly kind: "removeThemeToken";
      readonly theme: string;
      readonly token: string;
    }
  | {
      /** Sets or (with `null`) removes a diagram property such as `title` or `direction`. */
      readonly kind: "setDiagramProperty";
      readonly diagram: string;
      readonly property: string;
      readonly value: string | number | null;
    }
  | {
      /** Declares a named port in an element's block. */
      readonly kind: "addPort";
      readonly diagram: string;
      readonly element: string;
      readonly name: string;
      readonly side: "north" | "south" | "east" | "west";
      /** Position along the side from 0 to 1; 0.5 is written as no percentage. */
      readonly position?: number;
    }
  | {
      /** Removes a named port that no route uses. */
      readonly kind: "removePort";
      readonly diagram: string;
      readonly element: string;
      readonly name: string;
    }
  | {
      /** Moves sibling declarations into a new group. */
      readonly kind: "groupElements";
      readonly diagram: string;
      readonly elements: readonly string[];
      readonly id: string;
      readonly label: string;
    }
  | {
      /**
       * Turns a flow `node` or a free `box` into a group with the same id, label and block, which
       * holds `children` (siblings moved in, each with its `place` in the new interior when `at`
       * is given). Its styles keep everything but `shape` (`square` and `rectangle` become
       * `radius 0`); `size` is written when the element has none.
       */
      readonly kind: "convertToContainer";
      readonly diagram: string;
      readonly element: string;
      readonly children: readonly { readonly id: string; readonly at?: Point }[];
      readonly size?: { readonly width: number; readonly height: number };
    }
  | {
      /** Replaces a group with its children. */
      readonly kind: "ungroup";
      readonly diagram: string;
      readonly group: string;
    }
  | {
      /** Inserts the statements of a `diagram <id>: flow { }` fragment into the diagram. */
      readonly kind: "insertFragment";
      readonly diagram: string;
      readonly fragment: string;
    }
  | {
      /**
       * Moves a declaration among the declarations of its block: `front` last (drawn on top),
       * `back` first, `forward` and `backward` past one neighbour.
       */
      readonly kind: "reorderElement";
      readonly diagram: string;
      readonly element: string;
      readonly to: "front" | "back" | "forward" | "backward";
    }
  | {
      /**
       * Moves an element's declaration, with its block and the comments attached to it, into the
       * block of the group `parent`, or into the diagram body with `null`, after the last
       * declaration there or before the declaration at `index`. An implicit element gains its
       * declaration there. Relations, styles and animations stay where they are. Into a list
       * group, the element's `place` goes: the list places its children. Flow and free diagrams;
       * on a gantt chart it moves a task, milestone or marker into a section or the top level of
       * the chart, and a section among the sections, by `parent` and `index` alone.
       */
      readonly kind: "moveElement";
      readonly diagram: string;
      readonly element: string;
      readonly parent: string | null;
      /**
       * The element's new `place`, in the interior coordinates of `parent`; the place stays without
       * it. Refused when `parent` is a list group.
       */
      readonly at?: Point;
      /**
       * The position among the declarations of the destination block, the moved one included when
       * it is already there, at which the declaration goes: before the declaration at that index,
       * after the last when it is absent or past the end. A whole number from 0. Within the
       * element's own block it reorders.
       */
      readonly index?: number;
    }
  | {
      /** Renames a layer in `layers` and in every `layer` statement of the diagram. */
      readonly kind: "renameLayer";
      readonly diagram: string;
      readonly layer: string;
      readonly name: string;
    }
  | {
      /**
       * Sets or (with `null`) removes the `layer` or `link` statement of an element or relation,
       * or the `kind async` of a sequence message. On a group of a free diagram, `layout`
       * (`column` or `row`; null removes it with `spacing` and `align`), `spacing` (0 to 400) and
       * `align` (`start`, `center`, `end`, `stretch`) make it a list, among the group's own
       * statements.
       */
      readonly kind: "setElementProperty";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation";
      readonly property: "layer" | "link" | "kind" | "url" | "layout" | "spacing" | "align";
      /** A word or a string; a number for `spacing`. */
      readonly value: string | number | null;
    }
  | {
      /** Sequence diagrams: makes a participant the `index`-th (0-based) of its block. */
      readonly kind: "reorderParticipant";
      readonly diagram: string;
      readonly participant: string;
      readonly index: number;
    }
  | {
      /**
       * Sequence diagrams: moves an event past its neighbour, into or out of fragments and calls
       * (`direction`), or right after or right before another event (`to`); validated. Exactly one
       * of `direction` and `to` is given.
       */
      readonly kind: "moveEvent";
      readonly diagram: string;
      readonly event: string;
      readonly direction?: "up" | "down";
      /**
       * The destination: the statement goes right after or right before the statement of the
       * named event (a key), in the block that holds it, at its indentation and with its comments.
       */
      readonly to?: { readonly after: string } | { readonly before: string };
    }
  | {
      /** Sequence diagrams: writes or (with 0 or null) removes `space <event>` or `gap <participant>`. */
      readonly kind: "setSpacing";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "event" | "participant";
      /**
       * Pixels; null or 0 removes the statement. A `gap` may be negative between two
       * participants; a `space` and a `gap` on the outer side of the first or last participant may not.
       */
      readonly amount: number | null;
      /** The side: `before` (the default, never written) or `after`. */
      readonly side?: "before" | "after";
    }
  | {
      /**
       * Sequence diagrams: inserts an event statement after an event, first in a fragment branch,
       * or after the last event.
       */
      readonly kind: "insertEvent";
      readonly diagram: string;
      readonly statement: string;
      readonly after?: string;
      /** First in a fragment's branch, or last in a call's block (created when it has none). */
      readonly inside?:
        { readonly fragment: string; readonly branch: number } | { readonly message: string };
    }
  | {
      /**
       * Sequence diagrams: moves the consecutive events right after a call into its block,
       * creating the block when it has none; their text moves whole, comments included.
       */
      readonly kind: "nestInCall";
      readonly diagram: string;
      readonly call: string;
      readonly events: readonly string[];
    }
  | {
      /**
       * Sequence diagrams: moves the events of a call's block out after the call, each `return`
       * answering it written as a reply; the block goes when only events were in it.
       */
      readonly kind: "unnestCall";
      readonly diagram: string;
      readonly call: string;
    }
  | {
      /** Sequence diagrams: wraps consecutive sibling events in a new fragment. */
      readonly kind: "wrapInFragment";
      readonly diagram: string;
      readonly events: readonly string[];
      readonly operator: string;
      readonly condition?: string;
      readonly id?: string;
    }
  | {
      /** Sequence diagrams: replaces a fragment with the events of its first branch. */
      readonly kind: "unwrapFragment";
      readonly diagram: string;
      readonly fragment: string;
    }
  | {
      /** Sequence diagrams: adds an `else`, `and` or `option` branch. */
      readonly kind: "addBranch";
      readonly diagram: string;
      readonly fragment: string;
      readonly condition?: string;
    }
  | {
      /** C4 views: draws an entity of the model: adds it to `include`, or out of `exclude`. */
      readonly kind: "includeEntity";
      readonly diagram: string;
      readonly entity: string;
    }
  | {
      /**
       * C4 views: stops drawing an entity: out of `include`, or into `exclude`; the view's
       * statements that only name it go too (with `cascade`; else they are listed).
       */
      readonly kind: "excludeEntity";
      readonly diagram: string;
      readonly entity: string;
      readonly cascade: boolean;
    }
  | {
      /**
       * C4 views: removes the view's statements that name a relation of its model, which another
       * file holds and loses it (with `cascade`; else they are listed as dependents, with the
       * view itself as drawing the relation unless `listDrawn` is false).
       */
      readonly kind: "forgetModelRelation";
      readonly diagram: string;
      /** The model relation's key: its id, or `<from>-><to>#<n>`. */
      readonly relation: string;
      readonly cascade: boolean;
      readonly listDrawn?: boolean;
    }
  | {
      /** C4 views: writes, changes or (with null) removes `label <target> "Text"`. */
      readonly kind: "setLocalLabel";
      readonly diagram: string;
      readonly target: string;
      readonly label: string | null;
    }
  | {
      /** Models: declares an entity in a parent entity, or at the model's root. */
      readonly kind: "createEntity";
      readonly model: string;
      readonly entityKind: string;
      readonly parent?: string;
      readonly id?: string;
      readonly label?: string;
    }
  | {
      /** Models: renames an entity in its declaration, model relations, views and links. */
      readonly kind: "renameEntity";
      readonly model: string;
      readonly entity: string;
      readonly newId: string;
    }
  | {
      /** Models: removes an entity with its children, relations and view statements (cascade). */
      readonly kind: "removeEntity";
      readonly model: string;
      readonly entity: string;
      readonly cascade: boolean;
    }
  | {
      /** Models: sets or (with null) removes an entity's label, description, technology or `external`. */
      readonly kind: "setEntityProperty";
      readonly model: string;
      readonly entity: string;
      readonly property: "label" | "description" | "technology" | "external" | "url";
      readonly value: string | boolean | null;
    }
  | {
      /** Models: adds a relation at the model's root. */
      readonly kind: "createModelRelation";
      readonly model: string;
      readonly from: string;
      readonly to: string;
      readonly label?: string;
      readonly id?: string;
      readonly technology?: string;
    }
  | {
      /** Models: moves one end of a relation to another entity, keeping its label, id and block. */
      readonly kind: "reconnectModelRelation";
      readonly model: string;
      readonly relation: string;
      readonly end: "from" | "to";
      readonly entity: string;
      /**
       * The view the end was dropped on, with the port (null: the layout chooses) and the point
       * written into its route of the relation, when it has one; the routes of the other views
       * follow the moved end by the usual rule.
       */
      readonly view?: string;
      readonly port?: string | null;
      readonly position?: number;
    }
  | {
      /**
       * C4 views of a file other than the model's: rewrites the end of the relation's routes that
       * no longer meets the drawn relation (the model moved it), or removes a route whose relation
       * the view no longer draws.
       */
      readonly kind: "rewriteRouteEnd";
      readonly diagram: string;
      /** The model relation's id. */
      readonly relation: string;
      readonly end: "from" | "to";
    }
  | {
      /**
       * Models: removes a relation with the view statements that name it (with `cascade`; else
       * they are listed as dependents, with the views of the file that draw the relation, other
       * than `view`).
       */
      readonly kind: "removeModelRelation";
      readonly model: string;
      readonly relation: string;
      readonly cascade: boolean;
      readonly view?: string;
    }
  | {
      /** Models: sets or (with null) removes a relation's label, technology, description or id. */
      readonly kind: "setModelRelationProperty";
      readonly model: string;
      readonly relation: string;
      readonly property: "label" | "technology" | "description" | "id";
      readonly value: string | null;
    }
  | {
      /** Sequence diagrams: names or renames a note or a fragment. */
      readonly kind: "renameEvent";
      readonly diagram: string;
      readonly event: string;
      readonly newId: string;
    }
  | {
      /**
       * Sequence diagrams: activates a participant right after a message, with the `deactivate`
       * after its reply; or removes that activation when there is one.
       */
      readonly kind: "toggleActivation";
      readonly diagram: string;
      readonly participant: string;
      readonly after: string;
    }
  | {
      /**
       * Sequence diagrams: removes an activation, lifecycle event, note, divider, delay or fragment.
       * An `activate` goes with its `deactivate` and a `deactivate` with its `activate`, in the
       * same edit (`activationPair`); an `activate` open to the end goes alone.
       */
      readonly kind: "removeEvent";
      readonly diagram: string;
      readonly event: string;
      /**
       * True removes an `activate` or a `deactivate` without its other end: for a caller that
       * read the pairs before a batch and removes the other end itself, or with the fragment or
       * call that holds it. A result with new errors is refused as always.
       */
      readonly alone?: boolean;
    }
  | {
      /**
       * Sequence diagrams: writes `tag "<text>"` in the block of a participant (`element`) or a
       * message (`relation`, a `return` included): before the tag at `index` when it is given,
       * else after the owner's last tag, else after the block's last property (before its
       * events), else first. A statement without a block gains ` { tag "<text>" }`, an implicit
       * participant is declared with that block where it keeps its column (before the statement
       * that names it first when the declarations come earlier in the order), and a block written
       * on one line opens onto lines when it gains a second statement.
       */
      readonly kind: "addTag";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation";
      /** One line of text, not empty, that the owner does not have yet. */
      readonly text: string;
      /** The position among the owner's tags, from 0; past the last tag is the end. */
      readonly index?: number;
    }
  | {
      /** Sequence diagrams: rewrites the text of the owner's tag at `index` (from 0). */
      readonly kind: "setTag";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation";
      readonly index: number;
      /** One line of text, not empty, that no other tag of the owner has. */
      readonly text: string;
    }
  | {
      /**
       * Sequence diagrams: deletes the owner's tag at `index` (from 0), and the block too when it
       * held nothing else: no other statement and no comment.
       */
      readonly kind: "removeTag";
      readonly diagram: string;
      readonly target: string;
      readonly targetKind: "element" | "relation";
      readonly index: number;
    }
  | {
      /**
       * Sequence diagrams: replaces the text of a note or the label of a divider or a delay; `null`
       * removes the label of a delay.
       */
      readonly kind: "setEventText";
      readonly diagram: string;
      readonly event: string;
      readonly text: string | null;
    }
  | {
      /** Sequence diagrams: places a note `over` participants, or `left of` or `right of` one. */
      readonly kind: "setNotePlacement";
      readonly diagram: string;
      readonly note: string;
      readonly position: "over" | "left" | "right";
      readonly participants: readonly string[];
    }
  | {
      /** Sequence diagrams: changes the operator of a fragment and the keywords of its branches. */
      readonly kind: "setFragmentOperator";
      readonly diagram: string;
      readonly fragment: string;
      readonly operator: string;
    }
  | {
      /** Sequence diagrams: sets or (with `null`) removes a branch condition. */
      readonly kind: "setFragmentCondition";
      readonly diagram: string;
      readonly fragment: string;
      readonly branch: number;
      readonly condition: string | null;
    }
  | {
      /**
       * Gantt charts: rewrites the schedule clauses of a task, milestone or marker. A field that is
       * absent keeps its clause and `null` removes it; only the clause's tokens change. `from` is a
       * date written as `from` on a task and as `at` on a milestone or marker; `after` lists ids;
       * `end` is one of `for`, `to` and `until` and replaces whatever end clause is written (a
       * milestone and a marker take none).
       */
      readonly kind: "setTaskSchedule";
      readonly diagram: string;
      readonly task: string;
      readonly from?: string | null;
      readonly after?: readonly string[] | null;
      readonly end?: TaskEnd | null;
    }
  | {
      /**
       * Gantt charts: writes the status words of a task or milestone after its clauses, replacing
       * the ones written: `done` or `active` for `status` (null for neither) and `critical`.
       */
      readonly kind: "setTaskStatus";
      readonly diagram: string;
      readonly task: string;
      readonly status: "done" | "active" | null;
      readonly critical: boolean;
    }
  | {
      /**
       * Gantt charts: inserts a `task`, `milestone`, `marker` or `section` statement into the
       * section `parent` (the top level without one), before the statement at `index` of that
       * block or after the last, with the clauses given. A section is written with its braces.
       */
      readonly kind: "createTask";
      readonly diagram: string;
      readonly elementKind: "task" | "milestone" | "marker" | "section";
      /** The first of `task1`, `milestone1`, `marker1` or `section1`… the file does not use by default. */
      readonly id?: string;
      /** Written after the id; without it the label is the id. */
      readonly label?: string;
      readonly parent?: string;
      readonly index?: number;
      readonly from?: string;
      readonly after?: readonly string[];
      readonly end?: TaskEnd;
    }
  | {
      /**
       * Gantt charts: writes, changes or (with `null`) removes one of the chart's statements that are
       * not diagram properties: `axisFormat` (a format), `ticks` (`1w`), `weekStart` (a weekday),
       * `axis`, `labels`, `display` and `dependencies` (one of their words), `dayWidth` (a number of
       * units) and `today` (`""` for the bare `today`, else a date).
       */
      readonly kind: "setChartStatement";
      readonly diagram: string;
      readonly statement: ChartStatement;
      readonly value: string | number | null;
    }
  | {
      /**
       * Gantt charts: rewrites the chart's `exclude` and `include` statements to the lists given
       * (weekday names, `weekends` and dates), deleting the one whose list is empty.
       */
      readonly kind: "setCalendar";
      readonly diagram: string;
      readonly exclude: readonly string[];
      readonly include: readonly string[];
    }
  | {
      /** Replaces the icon reference of an `icon` object or the path of an `image` object. */
      readonly kind: "setElementSource";
      readonly diagram: string;
      readonly element: string;
      readonly source: string;
    }
  | {
      /**
       * Appends an empty `diagram <id>: <type> { }` after the last top-level statement of the file,
       * with `language "0.2"` first in a file without a header.
       */
      readonly kind: "createDiagram";
      readonly type: CreatableDiagramType;
      /** The new diagram's id; the first of `diagram1`, `diagram2`… the file does not use by default. */
      readonly id?: string;
      /** Written as `title "…"` inside the new block. */
      readonly title?: string;
    }
  | {
      /** Adds a prepared diagram, and its model when required, in one insertion. */
      readonly kind: "createDiagramFromStarter";
      readonly starter: import("./starter-catalog.js").DiagramStarterId;
      readonly id?: string;
      readonly title?: string;
    }
  | {
      /**
       * Copies a flow diagram as drawn into a new free diagram after it, linking every object to
       * its source. Hosts pass the drawn boxes and the measures of the source's theme.
       */
      readonly kind: "convertToFree";
      readonly diagram: string;
      /** The new diagram's id; `<source>_free` (or `_2`, `_3`…) by default. */
      readonly id?: string;
      /** Boxes of every element in diagram coordinates (`LayoutResult.boxes`). */
      readonly boxes: ReadonlyMap<
        string,
        { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
      >;
      /**
       * Group padding and title band and the tag text size. A titled group's interior starts
       * `groupHeader` below its top edge; an untitled one's (label `""`, no description, no icon),
       * `groupPadding`.
       */
      readonly metrics: {
        readonly groupPadding: number;
        readonly groupHeader: number;
        readonly tagSize: number;
      };
    };

export type EditOperationKind = EditOperation["kind"];

/**
 * The styles of a new pen stroke, written in this order in its `style` statement; what is absent
 * keeps the default (the theme's `ink`, 3 wide, opaque, no heads).
 */
export interface PenStyle {
  /** A colour token such as `@highlight` (written bare) or a colour such as `#e03131` (quoted). */
  readonly stroke?: string;
  /** 1 to 64. */
  readonly width?: number;
  /** 0 to 1. */
  readonly opacity?: number;
  /** A head of `ARROWHEADS` at the last point. */
  readonly arrowhead?: string;
  /** A head of `ARROWHEADS` at the first point. */
  readonly arrowtail?: string;
}

/** The statements of a gantt chart that `setChartStatement` writes. */
export type ChartStatement =
  | "axisFormat"
  | "ticks"
  | "weekStart"
  | "axis"
  | "labels"
  | "display"
  | "dependencies"
  | "dayWidth"
  | "today";

/** The types of diagrams `createDiagram` writes: C4 views need a model, written in text. */
export type CreatableDiagramType = "flow" | "free" | "sequence" | "gantt";

/**
 * How a task of a gantt chart ends: for a duration (`"10d"`, a number above 0 and one of `s`,
 * `min`, `h`, `d`, `w`), to the end of a date, or until the start of other tasks.
 */
export type TaskEnd =
  { readonly for: string } | { readonly to: string } | { readonly until: readonly string[] };

export interface EditPlan {
  readonly operation: EditOperation;
  /** Revision of the document the plan was computed against. */
  readonly baseRevision: number;
  /** Minimal edits against the text of `baseRevision`. */
  readonly edits: readonly TextEdit[];
  /** Edits that restore the original text when applied to the edited text. */
  readonly inverse: readonly TextEdit[];
  /** Information for the user, such as comments that mention a renamed element. */
  readonly notes: readonly string[];
}

export type DependentKind =
  | "element"
  | "relation"
  | "place"
  | "size"
  | "route"
  | "label"
  | "style"
  | "animate"
  | "constraint"
  | "link"
  | "event"
  | "space"
  | "gap"
  | "story"
  | "export"
  /** A note attached to the element: removing the element leaves the note without its clause. */
  | "attachment";

/** A statement that depends on the target of an operation. */
export interface Dependent {
  readonly kind: DependentKind;
  readonly name: string;
  readonly description: string;
  readonly range: Range;
}

export interface EditRejection {
  readonly code: string;
  readonly reason: string;
  /** The code of the model's diagnostic that the edit would add, when `reason` is its message. */
  readonly diagnostic?: string;
  readonly dependents?: readonly Dependent[];
  /** In a batch, the index of the operation that was refused. */
  readonly operationIndex?: number;
}

export type PlanResult =
  | { readonly ok: true; readonly plan: EditPlan }
  | { readonly ok: false; readonly rejection: EditRejection };

export interface VersionedDocument {
  readonly text: string;
  readonly revision: number;
}

export type ApplyResult =
  | { readonly ok: true; readonly document: VersionedDocument }
  | { readonly ok: false; readonly rejection: EditRejection };

export interface PlanOptions {
  /** Revision of the text that was compiled; defaults to 0. */
  readonly revision?: number;
}
