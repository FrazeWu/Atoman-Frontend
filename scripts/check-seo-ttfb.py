#!/usr/bin/env python3
"""Bounded, anonymous production SEO TTFB probe. Uses curl; no Ahrefs credits."""
import argparse
import collections
import json
import math
import re
import statistics
import subprocess
import time
import urllib.parse
import xml.etree.ElementTree as ET

ORIGIN = "https://www.atoman.org"
HUBS = ["/", "/books", "/music", "/movies", "/sitemap.xml", "/sitemap-songs.xml", "/sitemap-songs.xml?page=1"]
DETAIL = re.compile(r"^/(?:posts/post|books/(?:work|edition|lists)|music/(?:artist|album|song)|movies/(?:work|person|list)|videos/(?:watch|collections)|forum/topic|podcasts/episode|debate)/[0-9a-f-]{36}$", re.I)


def fetch_xml(path):
    raw = subprocess.check_output(["curl", "-fsS", "--max-time", "15", ORIGIN + path])
    return ET.fromstring(raw)


def choose_paths(limit):
    groups = collections.defaultdict(list)
    for sitemap in ("/sitemap.xml", "/sitemap-songs.xml?page=1"):
        for elem in fetch_xml(sitemap).iter():
            if not elem.tag.endswith("}loc") or not elem.text:
                continue
            url = urllib.parse.urlsplit(elem.text)
            if url.scheme != "https" or url.netloc != "www.atoman.org" or url.query or url.fragment:
                continue
            if DETAIL.fullmatch(url.path):
                prefix = url.path.rsplit("/", 1)[0]
                if url.path not in groups[prefix] and len(groups[prefix]) < 2:
                    groups[prefix].append(url.path)
    return (HUBS + [p for paths in groups.values() for p in paths])[:limit]


def probe(path):
    raw = subprocess.check_output(["curl", "-sS", "--max-time", "15", "-o", "/dev/null", "-D", "-", "-w", "\nMETRIC %{http_code} %{time_namelookup} %{time_appconnect} %{time_starttransfer} %{time_total}", ORIGIN + path], text=True)
    headers, metric = raw.rsplit("\nMETRIC ", 1)
    status, dns, tls, ttfb, total = metric.split()
    cache = re.findall(r"^x-atoman-(?:seo-html|sitemap)-cache:\s*(\S+)", headers, re.M | re.I)
    return {"status": int(status), "dns_ms": round(float(dns)*1000, 1), "tls_ms": round(float(tls)*1000, 1), "ttfb_ms": round(float(ttfb)*1000, 1), "total_ms": round(float(total)*1000, 1), "internal_cache": cache[-1] if cache else "unreported"}


def summarize(rows, key):
    values = sorted(row[key]["ttfb_ms"] for row in rows if row[key].get("status") == 200)
    return {"count": len(values), "median_ms": statistics.median(values), "p95_ms": values[math.ceil(len(values)*0.95)-1], "above_500_ms": sum(v > 500 for v in values)} if values else {"count": 0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=21, choices=range(1, 31), metavar="1-30")
    parser.add_argument("--paths", nargs="+", help="Reuse exact sample paths from a previous run (public allowlist only)")
    args = parser.parse_args()
    paths = args.paths or choose_paths(args.limit)
    if len(paths) > 30 or any(p not in HUBS and not DETAIL.fullmatch(p) for p in paths):
        parser.error("only up to 30 public hub/detail paths are allowed")
    rows = []
    for path in paths:
        row = {"path": path}
        for key in ("first", "repeat"):
            try:
                row[key] = probe(path)
            except (subprocess.SubprocessError, ValueError) as exc:
                row[key] = {"error": str(exc)}
            time.sleep(0.15)
        rows.append(row)
    print(json.dumps({"note": "first request is not guaranteed to be a cache miss; P95 is a bounded sample, not a site SLA", "first": summarize(rows, "first"), "repeat": summarize(rows, "repeat"), "pages": rows}, indent=2))
    return int(any(row[k].get("status") != 200 for row in rows for k in ("first", "repeat")))


if __name__ == "__main__":
    raise SystemExit(main())
