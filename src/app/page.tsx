import VoiceAgent from "@/components/VoiceAgent";
import propertyData from "../../data/property.json";
import type { PropertyData } from "@/lib/types";

export default function Home() {
  const property = propertyData as PropertyData;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 py-6">
      <header className="mb-4 text-center">
        <span className="inline-block rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-xs font-medium tracking-wide text-sky-300">
          Front Desk Demo
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-100">
          {property.propertyName}
        </h1>
        <p className="mt-1 text-sm text-slate-400">{property.description}</p>
      </header>

      <VoiceAgent property={property} />
    </main>
  );
}
