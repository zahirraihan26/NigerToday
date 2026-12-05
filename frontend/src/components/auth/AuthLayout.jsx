"use client";

import Image from "next/image";

const LOGO_SRC = "/upload/bg_logo.png";
const BG_SRC = "/upload/login_bg.jpg";

/**
 * Shared split-screen authentication shell used by login and password recovery pages.
 */
export default function AuthLayout({ title, subtitle, children }) {
  return (
    <main className="min-h-screen w-full flex flex-col lg:flex-row bg-white font-inter">
      {/* Left Side: Brand Showcase & Stats (Hidden on small screens, flex on large) */}
      <div className="hidden lg:flex relative lg:w-1/2 min-h-screen p-8 lg:p-12 flex-col justify-between overflow-hidden bg-slate-900 text-white">
        <div className="absolute inset-0 z-0">
          <Image
            src={BG_SRC}
            alt="Dashboard Background"
            fill
            priority
            className="object-cover object-center blur-[1px] opacity-100"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/30" />
        </div>

        <div className="relative z-10">
          <div className="relative w-40 h-40">
            <Image
              src={LOGO_SRC}
              alt="NigerToday TV Logo"
              fill
              className="object-contain object-left"
            />
          </div>
        </div>

        <div className="relative z-10 my-auto py-8 max-w-lg">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4 leading-tight">
            Know who to call today.
          </h1>

          <p className="text-slate-200 text-sm sm:text-base leading-relaxed mb-8 opacity-90">
            Track every customer subscription, see who is expiring, and send renewal reminders in one place.
          </p>

          <div className="flex flex-col gap-3 w-58 max-w-xs">
            <div className="bg-white rounded-2xl px-5 py-3.5 flex items-center gap-3 shadow-lg">
              <span className="text-emerald-600 font-extrabold text-xl w-6 text-center">24</span>
              <span className="text-xs font-semibold text-slate-800 tracking-tight">customers active</span>
            </div>

            <div className="bg-white rounded-2xl px-5 py-3.5 flex items-center gap-3 shadow-lg">
              <span className="text-amber-500 font-extrabold text-xl w-6 text-center">4</span>
              <span className="text-xs font-semibold text-slate-800 tracking-tight">expiring this month</span>
            </div>

            <div className="bg-white rounded-2xl px-5 py-3.5 flex items-center gap-3 shadow-lg">
              <span className="text-rose-600 font-extrabold text-xl w-6 text-center">2</span>
              <span className="text-xs font-semibold text-slate-800 tracking-tight">expired — follow up</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[11px] text-slate-300 font-normal opacity-80">
          Private owner dashboard · Works on phone and computer
        </div>
      </div>

      {/* Right Side: Form Content */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-8 lg:p-12 bg-white min-h-screen">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden relative w-24 h-24 mb-2">
            <Image
              src={LOGO_SRC}
              alt="NigerToday TV Logo"
              fill
              className="object-contain object-left"
            />
          </div>

          <div>
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
              {title}
            </h2>
            <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
          </div>

          {children}
        </div>
      </div>
    </main>
  );
}
