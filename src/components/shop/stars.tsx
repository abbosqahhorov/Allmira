import type { ReactNode } from "react";
import { Icon } from "../icon";

export const Stars = ({ value }: { value: number }) => (
  <span className="stars" role="img" aria-label={`5 dan ${value}`}>{"★".repeat(value)}<s>{"★".repeat(5 - value)}</s></span>
);

export const Rating = ({ rating }: { rating: { average: number; count: number } }) => (
  <span className="rating" aria-label={`Bahosi ${rating.average.toFixed(1)}, ${rating.count} ta sharh`}><i>★</i> <b>{rating.average.toFixed(1)}</b> ({rating.count})</span>
);

export const Hint = ({ children }: { children: ReactNode }) => <p className="hint"><Icon name="info" /><span>{children}</span></p>;
