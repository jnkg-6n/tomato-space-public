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

// Complete a pending bold span only for display, leaving code and saved text intact.
function previewLine(text) {
  const start = text.lastIndexOf("\n") + 1;
  const line = text.slice(start);
  if (/[\\`]/.test(line) || /^(?: {4}|\t)/.test(line) || /^(?: {0,3})(?:```|~~~)/m.test(text))
    return text;
  const markers = line.split("**");
  if (markers.length % 2) return text;
  const tail = markers.at(-1);
  if (!tail) return text.slice(0, -2);
  if (/^\s/.test(tail)) return text;
  return `${text.trimEnd().replace(/\*$/, "")}**`;
}

/** @param {{text: string, streaming?: boolean}} props */
function Answer({ text, streaming }) {
  return createElement(
    Markdown,
    { components, skipHtml: true },
    streaming ? previewLine(text) : text,
  );
}

export default memo(Answer);
