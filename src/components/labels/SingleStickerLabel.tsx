"use client";

import React, { useLayoutEffect, useRef } from "react";
import { Battery, Package, Smartphone } from "lucide-react";
import { Product } from "@/lib/types";
import { isManualSticker } from "@/lib/manualSticker";
import { productLabel } from "@/lib/labelLayout";
import { productCategory, productQuality } from "@/lib/categories";

interface SingleStickerLabelProps {
  product: Product;
  widthMm: number;
  heightMm: number;
}

function fitText(text: HTMLSpanElement, maxPt: number) {
  const slot = text.parentElement!;
  const fits = () =>
    text.offsetHeight <= slot.clientHeight &&
    text.scrollWidth <= slot.clientWidth;

  text.style.fontSize = `${maxPt}pt`;
  if (fits()) return;

  // Measure wrapped lines in the actual label, independent of preview zoom.
  let lower = 0;
  let upper = maxPt;
  while (upper - lower > 0.125) {
    const size = (lower + upper) / 2;
    text.style.fontSize = `${size}pt`;
    if (fits()) lower = size;
    else upper = size;
  }
  text.style.fontSize = `${Math.floor(lower * 100) / 100}pt`;
}

export default function SingleStickerLabel({
  product,
  widthMm,
  heightMm,
}: SingleStickerLabelProps) {
  const manual = isManualSticker(product);
  const model = manual ? product.modelo : productLabel(product);
  const quality = productQuality(product.calidad || "ORIGINAL");
  const category = productCategory(product.categoria);
  const Icon =
    category === "DISPLAY"
      ? Smartphone
      : category === "BATERIA"
        ? Battery
        : Package;
  const modelRef = useRef<HTMLSpanElement>(null);
  const qualityRef = useRef<HTMLSpanElement>(null);
  const compact = Math.min(widthMm / 40, heightMm / 20, 1);
  const logoMm = Math.min(widthMm * 0.29, heightMm * 0.72, 23);

  useLayoutEffect(() => {
    fitText(modelRef.current!, Math.min(heightMm * 0.54, 22));
    if (!manual) fitText(qualityRef.current!, Math.min(heightMm * 0.35, 12));
  }, [model, quality, widthMm, heightMm, manual]);

  return (
    <div
      className="single-sticker-label"
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        padding: `${1.2 * compact}mm`,
        boxSizing: "border-box",
        border: "0.2mm solid #a59b87",
        borderBlockStart: `${0.6 * compact}mm solid #ad7820`,
        background: "#fff",
        color: "#151310",
        fontFamily: "Arial, 'Helvetica Neue', Helvetica, sans-serif",
        display: "grid",
        gridTemplateColumns: `${logoMm}mm minmax(0, 1fr)`,
        gridTemplateRows: "minmax(0, 1fr)",
        gap: `${1.25 * compact}mm`,
        overflow: "hidden",
      }}
    >
      {/* The original artwork is shared with the rest of the site. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="EL ARCA Display Club"
        style={{
          width: "100%",
          height: "100%",
          minHeight: 0,
          objectFit: "contain",
        }}
      />

      <div
        style={{
          borderInlineStart: "0.2mm solid #d8c08b",
          paddingInlineStart: `${1.25 * compact}mm`,
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          gridTemplateRows: manual
            ? "minmax(0, 1fr)"
            : `minmax(0, 1fr) ${4.8 * compact}mm`,
          minWidth: 0,
          minHeight: 0,
          textTransform: "uppercase",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          <span
            ref={modelRef}
            style={{
              width: "100%",
              overflowWrap: "anywhere",
              fontWeight: 900,
              letterSpacing: "-0.025em",
              lineHeight: 1.04,
              whiteSpace: manual ? "pre-wrap" : undefined,
            }}
          >
            {model}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: `${0.8 * compact}mm`,
            ...(manual ? { display: "none" } : {}),
            borderRadius: "0.6mm",
            paddingInline: `${0.9 * compact}mm`,
            background: "#f7eed8",
            color: "#4d340b",
          }}
        >
          <Icon
            aria-hidden="true"
            style={{
              width: `${2.8 * compact}mm`,
              height: `${2.8 * compact}mm`,
              flexShrink: 0,
            }}
            strokeWidth={2.25}
          />
          <div
            style={{
              flex: 1,
              minWidth: 0,
              height: "100%",
              display: "flex",
              alignItems: "center",
              overflow: "hidden",
            }}
          >
            <span
              ref={qualityRef}
              style={{
                width: "100%",
                overflowWrap: "anywhere",
                fontWeight: 800,
                lineHeight: 1,
              }}
            >
              {quality}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
