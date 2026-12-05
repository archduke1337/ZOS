import * as React from "react"
import { Card as HeroCard } from "@heroui/react"

import { cn } from "@/lib/utils"

function Card({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <HeroCard
      data-slot="card"
      className={cn(className)}
      {...(props as object)}
    >
      {children}
    </HeroCard>
  )
}

function CardHeader({
  className,
  ...props
}: React.ComponentProps<typeof HeroCard.Header>) {
  return <HeroCard.Header data-slot="card-header" className={cn(className)} {...props} />
}

function CardTitle({
  className,
  ...props
}: React.ComponentProps<typeof HeroCard.Title>) {
  return <HeroCard.Title data-slot="card-title" className={cn(className)} {...props} />
}

function CardDescription({
  className,
  ...props
}: React.ComponentProps<typeof HeroCard.Description>) {
  return (
    <HeroCard.Description data-slot="card-description" className={cn(className)} {...props} />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className,
      )}
      {...props}
    />
  )
}

function CardContent({
  className,
  ...props
}: React.ComponentProps<typeof HeroCard.Content>) {
  return <HeroCard.Content data-slot="card-content" className={cn(className)} {...props} />
}

function CardFooter({
  className,
  ...props
}: React.ComponentProps<typeof HeroCard.Footer>) {
  return <HeroCard.Footer data-slot="card-footer" className={cn(className)} {...props} />
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
