import type { Metadata } from "next";
import Link from "next/link";

const ENV_PUBLIC_URL = process.env.NEXT_PUBLIC_APP_URL?.trim();
const PUBLIC_APP_URL = (
  ENV_PUBLIC_URL && /^https:\/\//i.test(ENV_PUBLIC_URL)
    ? ENV_PUBLIC_URL
    : "https://alpha-warriors-phi.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: "Alpha Warriors Fitness",
  description: "TRAIN • PUSH • DOMINATE — Official gym management & athlete portal.",
  openGraph: {
    title: "Alpha Warriors Fitness",
    description: "TRAIN • PUSH • DOMINATE",
    url: `${PUBLIC_APP_URL}/gym`,
    siteName: "Alpha Warriors Fitness",
    images: [
      {
        url: `${PUBLIC_APP_URL}/logo.jpg`,
        width: 512,
        height: 512,
        alt: "Alpha Warriors Fitness Logo",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Alpha Warriors Fitness",
    description: "TRAIN • PUSH • DOMINATE",
    images: [`${PUBLIC_APP_URL}/logo.jpg`],
  },
};

export default function PublicGymBrandPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
      <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-2xl space-y-5">
        <div className="w-28 h-28 mx-auto rounded-2xl overflow-hidden ring-2 ring-red-600/60 shadow-lg bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.jpg"
            alt="Alpha Warriors Fitness"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-black tracking-tight uppercase text-white">
            Alpha Warriors Fitness
          </h1>
          <p className="text-xs font-extrabold tracking-widest uppercase text-red-500">
            Train • Push • Dominate
          </p>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Official athlete communications, digital receipts, and membership portal.
        </p>

        <div className="pt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition"
          >
            Staff Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
