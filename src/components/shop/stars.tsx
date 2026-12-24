"use client";

import type { ReactNode } from "react";
import { Icon } from "../icon";
import { useT } from "./i18n";

export const Stars = ({ value }: { value: number }) => {
  const t = useT();
  return (
    <span className="stars" role="img" aria-label={t("5 dan {value}", { value })}>{"★".repeat(value)}<s>{"★".repeat(5 - value)}</s></span>
  );
};

export const Rating = ({ rating }: { rating: { average: number; count: number } }) => {
  const t = useT();
  return (
    <span className="rating" aria-label={t("Bahosi {x}, {n} ta sharh", { x: rating.average.toFixed(1), n: rating.count })}><i>★</i> <b>{rating.average.toFixed(1)}</b> <span className="short">({rating.count})</span><span className="long">{t("{n} ta sharh", { n: rating.count })}</span></span>
  );
};

export const Hint = ({ children }: { children: ReactNode }) => <p className="hint"><Icon name="info" /><span>{children}</span></p>;
