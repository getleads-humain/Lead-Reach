import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

const root = createRoot(document.getElementById("root"));
window.__reactRender = (frame, color) => {
  flushSync(() =>
    root.render(
      React.createElement(
        React.Fragment,
        null,
        Array.from({ length: window.__count }, (_, i) =>
          React.createElement("div", {
            className: "tile",
            key: i,
            style: { backgroundColor: color(i, frame) },
          }),
        ),
      ),
    ),
  );
};
