import { createElement, memo } from "react";
import Markdown from "react-markdown";

// Never load model-supplied images or render raw HTML in a conversation.
const components = {
  img: ({ alt }) => alt || null,
  a: ({ children, href }) =>
    /^https?:\/\//i.test(href || "")
      ? createElement("a", { href, target: "_blank", rel: "noopener noreferrer" }, children)
      : children,
};

/** @param {{text: string}} props */
function Answer({ text }) {
  return createElement(Markdown, { components, skipHtml: true }, text);
}

export default memo(Answer);
