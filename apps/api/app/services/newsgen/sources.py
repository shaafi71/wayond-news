"""FydBlock — Crypto & Global Finance news sources (RSS)."""

from __future__ import annotations
from dataclasses import dataclass


@dataclass(frozen=True)
class NewsSource:
    name: str
    rss_url: str
    weight: float = 1.0


CRYPTO_RSS_SOURCES: list[NewsSource] = [
    # ── Tier 1: Major crypto outlets ─────────────────────────────────────
    NewsSource("CoinDesk",         "https://www.coindesk.com/arc/outboundfeeds/rss/",  1.3),
    NewsSource("Cointelegraph",    "https://cointelegraph.com/rss",                    1.3),
    NewsSource("Decrypt",          "https://decrypt.co/feed",                          1.2),
    NewsSource("The Block",        "https://www.theblock.co/rss",                      1.2),
    NewsSource("Bitcoin Magazine", "https://bitcoinmagazine.com/.rss/full/",           1.1),
    NewsSource("CryptoSlate",      "https://cryptoslate.com/feed/",                    1.1),
    NewsSource("BeInCrypto",       "https://beincrypto.com/feed/",                     1.0),
    NewsSource("Crypto Briefing",  "https://cryptobriefing.com/feed/",                 1.0),
    # ── Tier 2: Exchange blogs ────────────────────────────────────────────
    NewsSource("Binance Blog",     "https://www.binance.com/en/blog/rss",              0.95),
    NewsSource("Coinbase Blog",    "https://www.coinbase.com/blog/index.xml",          0.95),
    NewsSource("Kraken Blog",      "https://blog.kraken.com/feed",                     0.9),
    # ── Tier 3: Global finance macro news ────────────────────────────────
    NewsSource("Reuters Business", "https://feeds.reuters.com/reuters/businessNews",   0.85),
]