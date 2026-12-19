import {
  Bird,
  BookOpen,
  Cat,
  Coffee,
  Dog,
  Flower2,
  Moon,
  Mountain,
  Rabbit,
  Sailboat,
  Star,
  Trees,
} from "lucide-react";
import { portraits } from "./profile-state";

const designs = [
  [Cat, "#fed5a5", "#763f26"],
  [Rabbit, "#f9d6dd", "#80465c"],
  [Dog, "#e1b999", "#4f372c"],
  [Bird, "#bcdfee", "#2c5462"],
  [Sailboat, "#b6ddd9", "#285950"],
  [Moon, "#334461", "#ffe5ab"],
  [Trees, "#395d54", "#e1efbb"],
  [Mountain, "#67768c", "#fffff7"],
  [Coffee, "#865842", "#ffdeb4"],
  [BookOpen, "#9892b8", "#fff9ef"],
  [Flower2, "#f3b6a5", "#853436"],
  [Star, "#ffde88", "#785422"],
] as const;

export function Portrait({ avatar }: { avatar: string }) {
  const index = portraits.indexOf(avatar);
  if (index >= 4) {
    const [Icon, background, color] = designs[index - 4];
    return (
      <span className="portrait" style={{ background, color }}>
        <Icon />
      </span>
    );
  }
  const url = index === -1 ? avatar : `/previews/${avatar}.webp`;
  return (
    <span
      className="portrait"
      style={{
        backgroundImage: `url("${url}")`,
        backgroundPosition: avatar === "lake" ? "94% center" : "center",
      }}
    />
  );
}
