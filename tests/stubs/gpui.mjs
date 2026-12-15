// Stand-ins for "gpui-kit" and "gpui-base" under Node. An element records what was
// called on it. A method Herdr's Spaces mod and the icon helper don't call throws,
// the nearest thing to `herdr-app check` where the app is not installed.

const BUILDERS = new Set([
  "absolute", "bg", "border_1", "border_color", "bottom", "child", "children", "cursor_pointer", "flex", "flex_1",
  "flex_auto", "flex_initial", "flex_none", "font_bold", "gap", "h", "hover", "id", "items_center", "justify_between",
  "justify_center", "justify_end", "left", "max_w", "min_h", "min_w", "mode", "mt", "on_click", "on_mouse_down",
  "on_mouse_move", "on_mouse_up", "on_size_change", "opacity", "overflow_y_scrollbar", "pb", "pl", "pr", "px", "py",
  "relative", "right", "rounded", "size", "size_full", "text_color", "text_size", "tooltip", "top", "track_scroll",
  "truncate", "w", "when",
]);

function element(kind, source) {
  const el = { kind, source, calls: [], args: {}, kids: [], props: {} };
  const proxy = new Proxy(el, {
    get(target, name) {
      if (typeof name === "symbol" || name in target) return target[name];
      if (!BUILDERS.has(name)) throw new Error(`.${name}() is not a method the Spaces mod uses`);
      return (...args) => {
        target.calls.push(name);
        target.args[name] = args;
        if (name === "child") {
          if (args[0] == null) throw new Error(".child() needs a child");
          target.kids.push(args[0]);
        } else if (name === "children") {
          if (!Array.isArray(args[0])) throw new Error(".children() needs a list");
          target.kids.push(...args[0]);
        } else if (name === "when") {
          return args[0] ? args[1](proxy) : proxy;
        } else if (name === "hover") {
          args[0](element("style"));
        } else if (name === "id" || name === "tooltip") {
          if (typeof args[0] !== "string" || !args[0]) throw new Error(`.${name}() needs text`);
          target.props[name] = args[0];
        }
        return proxy;
      };
    },
  });
  return proxy;
}

export class View {}
export const div = () => element("div");
export const h_flex = () => element("h_flex");
export const v_flex = () => element("v_flex");
export const svg = (path) => element("svg", path);
export const image = (path) => element("image", path);
export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) };
