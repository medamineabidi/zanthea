import type { MutableRefObject } from "react";
import { createRef } from "react";

export const pageScrollRef: MutableRefObject<HTMLDivElement | null> = createRef();
