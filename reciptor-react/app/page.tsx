import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <div className="w-full">
        <div className="mb-1 text-center">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
            Reciptor
          </p>
        </div>
        
        <div className="flex flex-col items-center mt-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <p className="p-1 text-xl text-zinc-200">Paweł</p>
          </div>
        </div>
      </div>
      
    </div>
  );
}
