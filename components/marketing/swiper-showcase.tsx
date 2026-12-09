"use client"

import Script from "next/script"
import { useCallback, useEffect, useRef } from "react"
import { CalendarDays, FileText, FolderKanban, UsersRound } from "lucide-react"

const areas = [
  { title: "Client management", summary: "Maintain client records, prepare quotes, and give contacts access to a dedicated portal.", Icon: UsersRound },
  { title: "Project delivery", summary: "Plan milestones, assign work, and track progress across engagements.", Icon: FolderKanban },
  { title: "Team operations", summary: "Review workloads and log time against the work your team delivers.", Icon: CalendarDays },
  { title: "Billing and budgets", summary: "Track project costs, issue invoices, and record payments.", Icon: FileText },
]

type SwiperInstance = { destroy?: () => void }
type SwiperCtor = new (el: string, options: Record<string, unknown>) => SwiperInstance

declare global {
  interface Window {
    Swiper?: SwiperCtor
  }
}

/**
 * Agency-workflow carousel. Swiper itself is loaded lazily from the CDN
 * (non-blocking `lazyOnload`, nonce'd for the CSP); until it arrives — or
 * if the CDN is unreachable — the same slides work as a native
 * scroll-snap strip, so the section is never blank or broken.
 */
export function SwiperShowcase({ nonce }: { nonce?: string }) {
  const swiperRef = useRef<SwiperInstance | null>(null)

  const init = useCallback(() => {
    if (swiperRef.current || !window.Swiper) return
    swiperRef.current = new window.Swiper(".workflow-swiper", {
      slidesPerView: "auto",
      spaceBetween: 0,
      keyboard: { enabled: true },
      a11y: { enabled: true },
    })
  }, [])

  useEffect(() => {
    init()
    return () => {
      swiperRef.current?.destroy?.()
      swiperRef.current = null
    }
  }, [init])

  return (
    <>
      <Script
        src="https://cdn.jsdelivr.net/npm/swiper@11.1.14/swiper-bundle.min.js"
        integrity="sha384-JiF4eFN9V3I2Fry7TzFM3XKdq0P3abiVxpOeHjGz4cwvas+uNg6pFWVmuD6MKXqG"
        crossOrigin="anonymous"
        strategy="lazyOnload"
        nonce={nonce}
        onLoad={init}
        onReady={init}
      />
      <div
        className="workflow-swiper swiper snap-x snap-mandatory overflow-x-auto pb-2"
        role="region"
        aria-roledescription="carousel"
        aria-label="Agency workflow"
      >
        <div className="swiper-wrapper flex">
          {areas.map(({ title, summary, Icon }, index) => (
            <div
              key={title}
              className="swiper-slide w-[85%] shrink-0 snap-start pr-8 sm:w-[46%] lg:w-[58%]"
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${areas.length}: ${title}`}
            >
              <div className="flex gap-4 border-b py-5">
                <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="space-y-1">
                  <h3 className="font-medium">{title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{summary}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
