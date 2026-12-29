import { ArrowDownLeft, ArrowUpLeft, CircleDollarSign, Diamond, Flame, Wallet } from "lucide-react";
export const ASSETS: Record<string, { name: string; color: string; glyph: string }> = {
  BTC: { name: "بیت‌کوین", color: "#f49a36", glyph: "₿" }, ETH: { name: "اتریوم", color: "#7b87d9", glyph: "Ξ" },
  USDT: { name: "تتر", color: "#24a183", glyph: "₮" }, TMN: { name: "تومان", color: "#697b94", glyph: "" },
  XAUT: { name: "تتر گلد", color: "#d4aa4a", glyph: "" }, PAXG: { name: "پکس گلد", color: "#c7a247", glyph: "" },
  USOON: { name: "نفت دیجیتال", color: "#8e79bb", glyph: "" }, SLVON: { name: "نقره دیجیتال", color: "#95a1b3", glyph: "" },
  COPXON: { name: "مس دیجیتال", color: "#bd7957", glyph: "" },
};
export function AssetIcon({ asset, small = false }: { asset: string; small?: boolean }) {
  const a = ASSETS[asset];
  return <span className={"asset-icon" + (small ? " asset-small" : "")} style={{ background: a?.color ?? "#64748b" }} aria-hidden="true">{a?.glyph || (asset === "TMN" ? <Wallet size={17} /> : ["XAUT", "PAXG"].includes(asset) ? <Diamond size={18} /> : asset === "USOON" ? <Flame size={18} /> : <CircleDollarSign size={18} />)}</span>;
}
export function Trend({ value }: { value: number | null | undefined }) {
  if (value == null || !Number.isFinite(Number(value))) return <span className="muted">—</span>;
  const n = Number(value), Icon = n >= 0 ? ArrowUpLeft : ArrowDownLeft;
  return <span className={"trend " + (n > 0 ? "up" : n < 0 ? "down" : "muted")}><Icon size={13} /><bdi>{n > 0 ? "+" : ""}{n.toLocaleString("fa-IR", { maximumFractionDigits: 2 })}٪</bdi></span>;
}
