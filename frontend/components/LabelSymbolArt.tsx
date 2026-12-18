"use client";

import type { ReactNode } from "react";
import {
  FRAGILE_FRAME_PATH,
  FRAGILE_GLASS_PATH,
  FRAGILE_TEXT_PATH,
  FRAGILE_VIEWBOX,
  LABEL_SYMBOL_RED,
  THIS_SIDE_UP_ARROW_PATH,
  THIS_SIDE_UP_FRAME_PATH,
  THIS_SIDE_UP_TITLE,
  THIS_SIDE_UP_VIEWBOX,
} from "@/lib/labelSymbolAssets";
import { mmToPx } from "@/lib/labelGenerator";

const corelFill = { fillRule: "evenodd" as const, clipRule: "evenodd" as const };

function ScaledSymbolArt({
  widthMm,
  heightMm,
  viewBox,
  children,
}: {
  widthMm: number;
  heightMm: number;
  viewBox: { w: number; h: number };
  children: ReactNode;
}) {
  const pad = Math.min(widthMm, heightMm) * 0.04;
  const innerW = widthMm - pad * 2;
  const innerH = heightMm - pad * 2;
  const scale = Math.min(innerW / viewBox.w, innerH / viewBox.h);
  const artW = viewBox.w * scale;
  const artH = viewBox.h * scale;
  const offsetX = pad + (innerW - artW) / 2;
  const offsetY = pad + (innerH - artH) / 2;

  return (
    <svg
      width={mmToPx(widthMm)}
      height={mmToPx(heightMm)}
      viewBox={`0 0 ${widthMm} ${heightMm}`}
      className="block bg-white"
      aria-hidden
    >
      <g transform={`translate(${offsetX}, ${offsetY}) scale(${scale})`}>{children}</g>
    </svg>
  );
}

/** SVG Corel „Fragile”. */
export function FragileLabelArt({ widthMm, heightMm }: { widthMm: number; heightMm: number }) {
  return (
    <ScaledSymbolArt widthMm={widthMm} heightMm={heightMm} viewBox={FRAGILE_VIEWBOX}>
      <g {...corelFill}>
        <path fill={LABEL_SYMBOL_RED} d={FRAGILE_FRAME_PATH} />
        <path fill={LABEL_SYMBOL_RED} d={FRAGILE_TEXT_PATH} />
        <path fill={LABEL_SYMBOL_RED} d={FRAGILE_GLASS_PATH} />
      </g>
    </ScaledSymbolArt>
  );
}

/** SVG Corel „This side up”. */
export function ThisSideUpLabelArt({ widthMm, heightMm }: { widthMm: number; heightMm: number }) {
  const { text, x, y, fontSize, textLength, lengthAdjust } = THIS_SIDE_UP_TITLE;

  return (
    <ScaledSymbolArt widthMm={widthMm} heightMm={heightMm} viewBox={THIS_SIDE_UP_VIEWBOX}>
      <g {...corelFill}>
        <path fill={LABEL_SYMBOL_RED} d={THIS_SIDE_UP_ARROW_PATH} />
        <path fill={LABEL_SYMBOL_RED} d={THIS_SIDE_UP_FRAME_PATH} />
        <text
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="alphabetic"
          textLength={textLength}
          lengthAdjust={lengthAdjust}
          fontFamily="Arial, Helvetica, sans-serif"
          fontWeight="700"
          fontSize={fontSize}
          fill={LABEL_SYMBOL_RED}
        >
          {text}
        </text>
      </g>
    </ScaledSymbolArt>
  );
}
