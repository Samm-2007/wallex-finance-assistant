// Multi-market universe available on Wallex (TMN quote). category drives basket diversification.
export const UNIVERSE = [
  { symbol: "BTCTMN", base: "BTC", category: "crypto", fa: "بیت‌کوین", risk: 3 },
  { symbol: "ETHTMN", base: "ETH", category: "crypto", fa: "اتریوم", risk: 3.5 },
  { symbol: "XAUTTMN", base: "XAUT", category: "gold", fa: "طلا (تترگلد)", risk: 1.5 },
  { symbol: "PAXGTMN", base: "PAXG", category: "gold", fa: "طلا (پکس‌گلد)", risk: 1.5 },
  { symbol: "SLVONTMN", base: "SLVON", category: "silver", fa: "نقره دیجیتال", risk: 2.5 },
  { symbol: "USOONTMN", base: "USOON", category: "oil", fa: "نفت دیجیتال", risk: 3 },
  { symbol: "COPXONTMN", base: "COPXON", category: "copper", fa: "مس دیجیتال", risk: 3 },
  { symbol: "USDTTMN", base: "USDT", category: "fx", fa: "تتر (دلار)", risk: 1 },
] as const;
export const NEWS_KEY: Record<string, string> = { BTC: "BTC", ETH: "ETH", XAUT: "XAUT", PAXG: "XAUT", SLVON: "SLVON", USOON: "USOON", COPXON: "COPXON", USDT: "USDT" };
// Note: Yuan (CNY) is not tradable on Wallex — tracked only via news tag CNY.
