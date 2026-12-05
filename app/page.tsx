"use client"

import { useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { ThemeSwitcher } from "@/components/theme-switcher"
import {
  ArrowRight,
  BarChart3,
  Users,
  FolderKanban,
  FileText,
  Receipt,
  Calendar,
  CheckCircle2,
  Zap,
  Shield,
  Globe,
} from "lucide-react"
import { Swiper, SwiperSlide } from "swiper/react"
import { Autoplay, Pagination } from "swiper/modules"
import "swiper/css"
import "swiper/css/pagination"
import Lenis from "lenis"

export default function HomePage() {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    })

    function raf(time: number) {
      lenis.raf(time)
      requestAnimationFrame(raf)
    }

    requestAnimationFrame(raf)

    return () => lenis.destroy()
  }, [])

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 border-b bg-background/80 backdrop-blur-md"
        aria-label="Main navigation"
      >
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Image src="/logo.png" alt="Zocav Logo" width={32} height={32} className="h-8 w-8" />
            <span className="text-xl font-bold">Zocav</span>
          </div>
          <div className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#testimonials" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Testimonials
            </a>
            <a href="#trust" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              About
            </a>
          </div>
          <div className="flex items-center gap-3">
            <ThemeSwitcher />
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/signup">
              <Button size="sm" className="bg-primary hover:bg-primary/90">
                Get Started
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 md:pt-40 md:pb-32 overflow-hidden" aria-labelledby="hero-heading">
        {/* Background gradient */}
        <div className="absolute inset-0 -z-10" aria-hidden="true">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary/20 rounded-full blur-3xl opacity-30" />
          <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-primary/10 rounded-full blur-3xl opacity-20" />
        </div>

        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-8">
              <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-medium text-primary">Agency Management Reimagined</span>
            </div>

            <h1
              id="hero-heading"
              className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight mb-6 text-balance"
            >
              Run Your Agency
              <span className="block text-primary">Like a Pro</span>
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto text-pretty">
              The all-in-one platform for media production, marketing, and web development agencies. Manage clients,
              projects, team, and finances in one beautiful dashboard.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/signup">
                <Button size="lg" className="bg-primary hover:bg-primary/90 h-12 px-8 text-base">
                  Start Free Trial
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg" className="h-12 px-8 text-base bg-transparent">
                  View Demo
                </Button>
              </Link>
            </div>

            <div className="flex items-center justify-center gap-8 mt-12 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>14-day free trial</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>No credit card required</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Cancel anytime</span>
              </div>
            </div>
          </div>

          {/* Dashboard Preview */}
          <div className="mt-16 md:mt-24 relative">
            <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent z-10 pointer-events-none" />
            <div className="rounded-xl border bg-card shadow-2xl overflow-hidden">
              <div className="bg-muted/50 border-b px-4 py-3 flex items-center gap-2">
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-500" />
                  <div className="w-3 h-3 rounded-full bg-yellow-500" />
                  <div className="w-3 h-3 rounded-full bg-green-500" />
                </div>
                <div className="flex-1 flex justify-center">
                  <div className="bg-background rounded-md px-4 py-1 text-xs text-muted-foreground">
                    app.zocav.com/dashboard
                  </div>
                </div>
              </div>
              <div className="p-6 bg-gradient-to-br from-card to-muted/20">
                {/* Mock Dashboard */}
                <div className="grid grid-cols-4 gap-4 mb-6">
                  {[
                    { label: "Total Revenue", value: "₹124,500", change: "+12.5%" },
                    { label: "Active Projects", value: "24", change: "+3" },
                    { label: "Team Members", value: "12", change: "+2" },
                    { label: "Pending Quotes", value: "8", change: "-1" },
                  ].map((stat, i) => (
                    <div key={i} className="bg-background rounded-lg border p-4">
                      <p className="text-xs text-muted-foreground">{stat.label}</p>
                      <p className="text-2xl font-bold mt-1">{stat.value}</p>
                      <p className="text-xs text-primary mt-1">{stat.change}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2 bg-background rounded-lg border p-4 h-48">
                    <p className="text-sm font-medium mb-4">Revenue Overview</p>
                    <div className="flex items-end gap-2 h-32">
                      {[40, 65, 45, 80, 55, 90, 70, 85, 60, 95, 75, 88].map((h, i) => (
                        <div key={i} className="flex-1 bg-primary/20 rounded-t" style={{ height: `${h}%` }}>
                          <div className="w-full bg-primary rounded-t" style={{ height: `${h * 0.7}%` }} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-background rounded-lg border p-4 h-48">
                    <p className="text-sm font-medium mb-4">Recent Activity</p>
                    <div className="space-y-3">
                      {[1, 2, 3, 4].map((_, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-muted" />
                          <div className="flex-1">
                            <div className="h-2 w-24 bg-muted rounded" />
                            <div className="h-2 w-16 bg-muted/50 rounded mt-1" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 md:py-32 bg-muted/30" aria-labelledby="features-heading">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 id="features-heading" className="text-3xl md:text-4xl font-bold mb-4">
              Everything You Need
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Powerful tools designed specifically for creative agencies to streamline operations and boost
              productivity.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: FolderKanban,
                title: "Project Management",
                description:
                  "Kanban boards, task tracking, and deadlines. Keep every project on track with visual workflows.",
              },
              {
                icon: Users,
                title: "Client CRM",
                description:
                  "Manage client relationships, track communications, and store all contact details in one place.",
              },
              {
                icon: Calendar,
                title: "Team Scheduling",
                description: "Assign tasks, track capacity, and manage your team's workload with smart scheduling.",
              },
              {
                icon: FileText,
                title: "Quote Builder",
                description:
                  "Create professional quotes with customizable templates and send them directly to clients.",
              },
              {
                icon: Receipt,
                title: "Expense Tracking",
                description: "Track project expenses, upload receipts, and monitor budgets in real-time.",
              },
              {
                icon: BarChart3,
                title: "Reports & Analytics",
                description: "Get insights into revenue, profitability, team performance, and project health.",
              },
            ].map((feature, i) => (
              <div key={i} className="bg-card border rounded-xl p-6 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <feature.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                <p className="text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Carousel */}
      <section id="testimonials" className="py-20 md:py-32" aria-labelledby="testimonials-heading">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 id="testimonials-heading" className="text-3xl md:text-4xl font-bold mb-4">
              Loved by Agencies Worldwide
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              See what creative teams are saying about Zocav
            </p>
          </div>

          <Swiper
            modules={[Autoplay, Pagination]}
            spaceBetween={24}
            slidesPerView={1}
            autoplay={{ delay: 5000, disableOnInteraction: false }}
            pagination={{ clickable: true }}
            breakpoints={{
              640: { slidesPerView: 2 },
              1024: { slidesPerView: 3 },
            }}
            className="pb-12"
          >
            {[
              {
                name: "Sarah Johnson",
                role: "Creative Director",
                company: "Studio Nine",
                content:
                  "Zocav transformed how we manage our projects. The Kanban board is intuitive and our team productivity increased by 40%.",
              },
              {
                name: "Michael Chen",
                role: "Agency Owner",
                company: "Digital Spark",
                content:
                  "The quote builder alone saved us hours every week. Now we can send professional proposals in minutes.",
              },
              {
                name: "Emily Rodriguez",
                role: "Project Manager",
                company: "Pixel Perfect",
                content:
                  "Tracking expenses and profitability has never been easier. We finally have full visibility into our financials.",
              },
              {
                name: "David Kumar",
                role: "Operations Manager",
                company: "Brand Lab",
                content: "The client CRM keeps everything organized. No more scattered emails and lost conversations.",
              },
              {
                name: "Lisa Thompson",
                role: "Founder",
                company: "Creative Co",
                content: "Switched from 5 different tools to just Zocav. It's been a game changer for our small team.",
              },
            ].map((testimonial, i) => (
              <SwiperSlide key={i}>
                <div className="bg-card border rounded-xl p-6 h-full flex flex-col">
                  <p className="text-muted-foreground mb-6 flex-1">&quot;{testimonial.content}&quot;</p>
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-lg font-semibold text-primary">
                        {testimonial.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </span>
                    </div>
                    <div>
                      <p className="font-semibold">{testimonial.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {testimonial.role} at {testimonial.company}
                      </p>
                    </div>
                  </div>
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      </section>

      {/* Trust Section */}
      <section id="trust" className="py-20 md:py-32" aria-labelledby="trust-heading">
        <div className="container mx-auto px-4">
          <h2 id="trust-heading" className="sr-only">
            Why trust Zocav
          </h2>
          <div className="grid md:grid-cols-3 gap-8 text-center">
            {[
              {
                icon: Shield,
                title: "Enterprise Security",
                description: "Bank-level encryption and compliance with industry standards.",
              },
              {
                icon: Zap,
                title: "Lightning Fast",
                description: "Built for speed with real-time updates across all devices.",
              },
              {
                icon: Globe,
                title: "Works Everywhere",
                description: "Access your dashboard from any device, anywhere in the world.",
              },
            ].map((item, i) => (
              <div key={i} className="flex flex-col items-center">
                <div
                  className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4"
                  aria-hidden="true"
                >
                  <item.icon className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-xl font-semibold mb-2">{item.title}</h3>
                <p className="text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 md:py-32 bg-primary text-primary-foreground" aria-labelledby="cta-heading">
        <div className="container mx-auto px-4 text-center">
          <h2 id="cta-heading" className="text-3xl md:text-4xl font-bold mb-4">
            Ready to Transform Your Agency?
          </h2>
          <p className="text-lg opacity-90 mb-8 max-w-2xl mx-auto">
            Join thousands of agencies already using Zocav to streamline their operations and grow their business.
          </p>
          <Link href="/signup">
            <Button size="lg" variant="secondary" className="h-12 px-8 text-base">
              Start Your Free Trial
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-12" role="contentinfo">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Image src="/logo.png" alt="Zocav Logo" width={32} height={32} className="h-8 w-8" />
              <span className="text-xl font-bold">Zocav</span>
            </div>
            <p className="text-sm text-muted-foreground">© 2025 Zocav. All rights reserved.</p>
            <nav className="flex items-center gap-6" aria-label="Footer navigation">
              <Link href="/privacy" className="text-sm text-muted-foreground hover:text-foreground">
                Privacy
              </Link>
              <Link href="/terms" className="text-sm text-muted-foreground hover:text-foreground">
                Terms
              </Link>
              <Link href="/contact" className="text-sm text-muted-foreground hover:text-foreground">
                Contact
              </Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  )
}
