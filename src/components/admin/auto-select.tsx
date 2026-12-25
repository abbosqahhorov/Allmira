"use client";

import type { ComponentProps } from "react";

/** Tanlangan zahoti formasini yuboradi */
export const AutoSelect = (props: ComponentProps<"select">) => <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
