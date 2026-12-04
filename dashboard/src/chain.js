// Which chain the backend uses (from GET /chain), shared through React context.
import { createContext, useContext, useEffect, useState } from "react";

export const SEPOLIA_CHAIN_ID = 11155111;
export const LOCAL_CHAIN_ID = 31337;

export const ChainContext = createContext(null);

export function useChain() {
  return useContext(ChainContext);
}

// Etherscan link for a tx hash or an address, or null on chains without an explorer.
export function explorerUrl(chain, kind, value) {
  if (!value || chain?.chain_id !== SEPOLIA_CHAIN_ID) return null;
  return `https://sepolia.etherscan.io/${kind === "address" ? "address" : "tx"}/${value}`;
}

export function networkName(chain) {
  if (!chain) return "chain offline";
  if (chain.chain_id === SEPOLIA_CHAIN_ID) return "Sepolia testnet";
  if (chain.chain_id === LOCAL_CHAIN_ID) return "local Hardhat chain";
  return `chain ${chain.chain_id}`;
}

export const isSepolia = (chain) => chain?.chain_id === SEPOLIA_CHAIN_ID;

// Whole seconds since `active` became true (0 while inactive). Ticks once a second.
export function useElapsed(active) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) {
      setSeconds(0);
      return undefined;
    }
    const start = Date.now();
    setSeconds(0);
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(id);
  }, [active]);
  return seconds;
}
