import React, { Suspense } from "react";
import { SequiturApp } from "../../components/SequiturApp";
import { SolanaWalletProvider } from "../../components/SolanaWalletProvider";

export default function AppTerminalPage() {
  return (
    <SolanaWalletProvider>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#07090d] flex items-center justify-center font-mono text-sm text-slate-400">
            Loading Sequitur Terminal...
          </div>
        }
      >
        <SequiturApp />
      </Suspense>
    </SolanaWalletProvider>
  );
}
