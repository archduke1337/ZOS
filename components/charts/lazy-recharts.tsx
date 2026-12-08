"use client"

import dynamic from "next/dynamic"
import type { ComponentProps, ComponentType } from "react"
import type * as Recharts from "recharts"
import type {
  CartesianGridProps,
  CellProps,
  LegendProps,
  PieProps,
  ResponsiveContainerProps,
  TooltipProps,
  XAxisProps,
  YAxisProps,
} from "recharts"

/**
 * Recharts is ~100 KB of chart code the dashboard and reports pages only
 * need after their data loads. Loading each used export on demand keeps it
 * out of the initial route bundles; `ssr: false` matches the previous
 * client-only rendering (ResponsiveContainer needs a DOM size anyway).
 *
 * The cast is localized here because recharts' class-component typings
 * (defaultProps widened to string) do not satisfy next/dynamic's
 * ComponentType check even though the runtime components are fine. Pages
 * keep full prop typing through the explicit generics.
 */
function lazyRecharts<P extends object>(name: keyof typeof Recharts) {
  return dynamic<P>(
    () => import("recharts").then(m => ({ default: m[name] as unknown as ComponentType<P> })),
    { ssr: false },
  )
}

export const ResponsiveContainer = lazyRecharts<ResponsiveContainerProps>("ResponsiveContainer")
export const AreaChart = lazyRecharts<ComponentProps<typeof Recharts.AreaChart>>("AreaChart")
export const Area = lazyRecharts<Record<string, unknown>>("Area")
export const Line = lazyRecharts<Record<string, unknown>>("Line")
export const XAxis = lazyRecharts<XAxisProps>("XAxis")
export const YAxis = lazyRecharts<YAxisProps>("YAxis")
export const CartesianGrid = lazyRecharts<CartesianGridProps>("CartesianGrid")
export const Tooltip = lazyRecharts<TooltipProps<number, string>>("Tooltip")
export const Legend = lazyRecharts<LegendProps>("Legend")
export const PieChart = lazyRecharts<ComponentProps<typeof Recharts.PieChart>>("PieChart")
export const Pie = lazyRecharts<PieProps>("Pie")
export const Cell = lazyRecharts<CellProps>("Cell")
